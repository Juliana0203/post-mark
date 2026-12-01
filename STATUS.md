# Estado Técnico del Proyecto — PostMark (`STATUS.md`)

> Análisis exhaustivo de la estructura del repositorio, dependencias (`package.json`), configuración (`app.json`, `tsconfig.json`), pantallas, servicios, hooks y componentes principales.
> **Fecha de análisis:** 2026-11-30 · **Último commit revisado:** `ea3e7a5`

---

## 0. Resumen de Arquitectura y `package.json`

El repositorio contiene **dos implementaciones paralelas**:

| Directorio | Stack | Estado actual |
|---|---|---|
| `postmark-app/` | React Native `0.86.3` · Expo SDK `~57.0.26` · React `19.2.3` · TypeScript `~6.0.3` | **App principal.** Fases 1–5 + mejoras sensoriales, caligrafía, matasellos multiestilo, cola offline y clustering en mapa. **Sin probar en dispositivo físico.** |
| `PostMark/` + `PostMark.xcodeproj/` | Swift 5.9+ · SwiftUI · SwiftData · AVFoundation · CoreLocation | **Prototipo nativo iOS congelado** en Fases 1 y 2. No compilado en el entorno de desarrollo ni actualizado con Fases 3–5. |

### Estructura de `postmark-app/`

```text
postmark-app/
├── App.tsx                       # GestureHandlerRootView + SafeAreaProvider + MainNavigator
├── index.ts                      # registerRootComponent(App)
├── app.json                      # Configuración Expo y permisos iOS/Android
├── package.json                  # Dependencias y scripts
├── tsconfig.json                 # extends expo/tsconfig.base + strict: true
├── AGENTS.md                     # Guía de agente (desalineada: indica Expo Router)
├── assets/sounds/                # 3 WAV sintetizados (11–28 KB)
└── src/
    ├── types/stamp.ts            # Modelo de datos (StampLocation, StampItem, StampRecord)
    ├── navigation/MainNavigator.tsx
    ├── hooks/useDeviceTilt.ts
    ├── screens/                  # CameraScreen, PassportView, WorldMapView, PostcardViewerScreen
    ├── services/                 # location, storage, share, sound, offlineQueue
    ├── utils/                    # clusterStamps, coordinateFormatter, dateFormatter, seededRandom
    └── components/
        ├── CameraHeader.tsx, CaptureButton.tsx, StampPreviewModal.tsx
        ├── stamps/               # StampPerforatedBorder, StampCard, VintagePostmark,
        │                         # VintagePostmarkVariants, AnimatedInkStamp,
        │                         # HolographicShine, StickerDropView
        └── postcards/            # PostcardFront, PostcardBack, PostcardCard,
                                  # InteractivePostcard, PostcardSheenOverlay,
                                  # ExportPostcardCanvas, PostcardActionsBar
```

### Hallazgos clave en `package.json`, `app.json` y tooling

1. **Dependencia obsoleta sin usar (`expo-av`)**: `postmark-app/package.json` mantiene `"expo-av": "^16.0.8"` junto a `"expo-audio": "~57.0.5"`. El propio `README.md` indica que `expo-av` dejó de existir en Expo SDK 57 y fue sustituida por `expo-audio`. Conviene eliminarla para evitar conflictos con `expo-doctor` o builds nativos/EAS.
2. **Corrupción de codificación UTF-8 (mojibake) en `postmark-app/app.json`**: las descripciones de permisos visibles para el usuario en iOS (`ios.infoPlist` y plugins `expo-camera` y `expo-location`, líneas 12, 13, 20 y 27) contienen texto corrupto: `"cÃ¡mara"`, `"convertirÃ¡s"`, `"ubicaciÃ³n"`.
3. **Uso de submódulos `/legacy` de Expo**: `storageService.ts` importa `expo-file-system/legacy` y `shareService.ts` importa `expo-file-system/legacy` y `expo-media-library/legacy`. Funciona hoy en SDK 57, pero genera deuda técnica para futuras actualizaciones.
4. **Sin scripts de calidad ni testing**: `package.json` solo define `start`, `android`, `ios` y `web`. No existen `typecheck`, `lint`, `test`, ESLint, Prettier ni pruebas unitarias.
5. **Desalineación con `AGENTS.md`**: `postmark-app/AGENTS.md` especifica el uso de Expo Router (`src/app/`), pero el proyecto usa navegación manual por estado local en `MainNavigator.tsx` + `Modal`.
6. **Tipografías acopladas a iOS**: `Georgia` y `Courier` están escritas directamente en más de una decena de estilos; en Android no existen con ese nombre y caerán a la fuente sans-serif por defecto.

---

## 1. Pantallas y Servicios Completos

### Pantallas y Navegación

| Módulo | Archivo | Estado | Resumen funcional |
|---|---|---|---|
| **Navegación principal** | `src/navigation/MainNavigator.tsx` | **Completa** | Barra flotante de 3 pestañas (`Cámara`, `Pasaporte`, `Mapa`), montaje exclusivo de la pestaña activa, háptico al cambiar, listener global de cola offline y `Modal` fullscreen para el visor. |
| **Cámara** | `src/screens/CameraScreen.tsx` | **Completa (con salvedades)** | `CameraView`, captura en paralelo con GPS (`Promise.all`), sonido + háptico de obturador, header con ubicación en vivo (`watchPositionAsync`) y contador de sellos, flujo hacia `StampPreviewModal`. *(Ver §2 sobre permisos denegados permanentemente).* |
| **Pasaporte** | `src/screens/PassportView.tsx` | **Completa** | Álbum agrupado por país en `SectionList` (2 columnas), orden alfabético en español dejando `"Ubicación Desconocida"` al final, estado vacío con CTA a cámara, confirmación de borrado con pulsación larga y animación de caída (`StickerDropView`) para la estampilla recién coleccionada. |
| **Mapa de recuerdos** | `src/screens/WorldMapView.tsx` | **Completa (con salvedades)** | `react-native-maps`, filtrado de sellos sin coordenadas reales (`0,0`), pines con miniatura fotográfica, clustering dinámico con pila visual e insignia `xN`, zoom animado al expandir clusters, banner vacío y tarjeta inferior con botón **Abrir**. *(Ver §3 sobre `fitAll` repetido).* |
| **Visor de postal** | `src/screens/PostcardViewerScreen.tsx` | **Completa (con bug crítico en export)** | Postal 3D interactiva (`InteractivePostcard`), edición y persistencia de nota, selector de estilo de matasellos (`Clásico`, `Aduana`, `Par Avion`), botón de volteo, barra de compartir/guardar y toasts. *(Ver §2 sobre `ExportPostcardCanvas` y Safe Area).* |

### Servicios

| Servicio | Archivo | Estado | Resumen funcional |
|---|---|---|---|
| **Ubicación y geocodificación** | `src/services/locationService.ts` | **Completo** | Solicitud de permisos en primer plano, lectura GPS de alta precisión, `reverseGeocodeStrict` y `reverseGeocode` tolerante a fallos offline (marca `needsGeocoding: true` en fallos de red y `false` en `"Sin resultados"`). |
| **Almacenamiento local** | `src/services/storageService.ts` | **Completo (con mejoras pendientes)** | CRUD completo (`getAllStamps`, `saveStamp`, `updateStamp`, `updateStampNote`, `deleteStamp`), copia de imágenes a `documentDirectory/stamps/`, rollback de archivo si falla AsyncStorage, borrado de imagen al eliminar y cola serializada de escrituras para evitar race conditions. |
| **Exportación y compartir** | `src/services/shareService.ts` | **Completo** | Captura PNG a ×3 mediante `react-native-view-shot`, hoja nativa con `expo-sharing`, guardado en Fototeca con permiso solo de escritura (`expo-media-library`) y limpieza del PNG temporal (`discardTempImage`). |
| **Audio y háptica** | `src/services/soundService.ts` | **Completo (con detalle async)** | Migrado a `expo-audio`, modo `playsInSilentMode: true` + `mixWithOthers`, precarga (`preloadSounds`) y 3 efectos combinados con `expo-haptics` (`playStampThud`, `playPaperRustle`, `playShutterClick`). |
| **Cola offline** | `src/services/offlineQueueService.ts` | **Funcional (con bug de bloqueo)** | Escucha reconexiones con `@react-native-community/netinfo`, procesa sellos con `needsGeocoding: true`, actualiza `storageService` y emite evento `onGeocodingUpdated` para refrescar la UI. *(Ver §2 sobre bloqueo ante `"Sin resultados"`).* |

### Hooks, Utilidades y Componentes Sólidos

- **Hooks**: `src/hooks/useDeviceTilt.ts` — completo (suscripción condicionada a `active` y `AppState === 'active'`, calibración relativa con deriva lenta y retorno a cero al pausar).
- **Utilidades**: `coordinateFormatter.ts`, `dateFormatter.ts`, `seededRandom.ts`, `clusterStamps.ts` — funcionales y desacopladas.
- **Componentes base listos**: `CameraHeader`, `CaptureButton`, `StampPerforatedBorder`, `VintagePostmark`, `PostcardFront`, `PostcardSheenOverlay`, `InteractivePostcard`, `PostcardActionsBar`, `AnimatedInkStamp`, `StickerDropView`, `ExportPostcardCanvas`.

---

## 2. Componentes con Lógica Incompleta, Bugs Funcionales o Datos Quemados

### A. Datos quemados / sintéticos (Mock / Placeholder Data)

| Ubicación | Qué está quemado o es sintético | Impacto |
|---|---|---|
| `src/components/stamps/StampCard.tsx` (L14, L24) | `DENOMINATIONS = ['$ 500', '€ 1.20', '£ 0.80', '¥ 90', '$ 1.50']` elegida por hash de `seed ?? country`. | No corresponde a la moneda real del país del sello (p. ej., una foto en Japón puede mostrar `£ 0.80` o Colombia `¥ 90`). |
| `src/components/stamps/VintagePostmarkVariants.tsx` (L33–45) | `fakeIataCode(city)` genera un código de 3 letras tomando iniciales o las primeras 3 letras de la ciudad. | Produce códigos ficticios/extraños (`New York` → `NEW`, `Los Angeles` → `LOS`, `Ubicación Desconocida` → `UBI`). |
| `src/components/postcards/PostcardBack.tsx` (L69–79) | `addressBlock` dibuja 3 líneas punteadas: las 2 primeras están siempre vacías (decorativas) y la 3.ª muestra solo las coordenadas. | No hay campos de destinatario ni dirección; es una maqueta visual parcial del dorso. |
| `assets/sounds/*.wav` | 3 archivos WAV sintetizados (11–28 KB). | Placeholder sonoro funcional; conviene reemplazarlos por foley real antes de lanzamiento. |
| Múltiples archivos | Constante `'Ubicación Desconocida'` duplicada como string literal en `CameraScreen.tsx` (L75) además de `UNKNOWN_LOCATION` (`locationService.ts`) y `UNKNOWN_COUNTRY` (`storageService.ts`). Paleta de colores (`#FDFBF7`, `#FAF7F2`, `#F4EEDD`, `#1F1F1F`, `#8B1E2D`, `#3A3633`, `#8A8174`) repetida inline en todos los componentes. | Riesgo de inconsistencias al cambiar textos, idiomas o tema visual. |

### B. Lógica incompleta y bugs funcionales detectados

1. **Bug crítico — La nota editada no se refleja en la imagen exportada**
   - **Archivos:** `src/screens/PostcardViewerScreen.tsx` (L100) y `src/components/postcards/PostcardBack.tsx` (L28).
   - **Causa:** `PostcardBack` inicializa `const [note, setNote] = useState(stamp.note ?? '')` una sola vez y nunca sincroniza el estado local si cambia la prop `stamp.note`. Para forzar el remontaje de `ExportPostcardCanvas`, `PostcardViewerScreen` tiene `key={`|`}` (un template literal roto que evalúa siempre a la constante `"|"` en lugar de incluir `note` y `postmarkStyle`).
   - **Efecto:** al escribir o modificar una nota en el visor y pulsar **Compartir** o **Guardar en Fotos**, el PNG exportado sigue mostrando la nota inicial/vacía.

2. **Pérdida silenciosa de cambios al abrir el visor desde la vista previa**
   - **Archivos:** `src/components/StampPreviewModal.tsx` (L65, L98) y `src/components/postcards/PostcardCard.tsx` (L29–35).
   - **Causa:**
     - Al abrir `PostcardViewerScreen` desde `StampPreviewModal`, `stamp` aún no tiene `id`. `PostcardViewerScreen` solo persiste `note` y `postmarkStyle` si `if (stamp.id)` es verdadero, y no devuelve los cambios al modal padre. Al cerrar el visor y pulsar **Coleccionar**, la nota y el estilo elegidos se pierden.
     - En modo `Postal` dentro de `StampPreviewModal`, `PostcardCard` envuelve `PostcardBack` (que tiene `editable = true` por defecto) dentro de un `<Pressable onPress={toggle}>` sin `onNoteCommit`: tocar para escribir compite con voltear la tarjeta y cualquier texto ingresado se descarta.
     - `StampPreviewModal` tampoco reinicia `mode` a `'stamp'` ni `error` a `null` cuando llega una nueva captura.

3. **Feature a medio cablear — `isFavorite` sin interfaz de usuario**
   - **Archivos:** `src/types/stamp.ts` (L16), `src/services/storageService.ts` (L66), `src/components/StampPreviewModal.tsx` (L46).
   - **Detalle:** el campo `isFavorite: boolean` forma parte del modelo y del patch de `updateStamp`, pero siempre se guarda en `false` y no existe ningún botón para marcar favoritos ni filtro en `PassportView` o `WorldMapView`.

4. **Bloqueo permanente en la cola offline ante coordenadas sin dirección**
   - **Archivo:** `src/services/offlineQueueService.ts` (L38–43).
   - **Detalle:** `processGeocodingQueue()` llama a `reverseGeocodeStrict()` y ante **cualquier** excepción ejecuta `break`. Si un sello tiene coordenadas válidas pero sin resultados geocodificables (p. ej. océano o zona remota, que lanza `Error('Sin resultados')`), nunca se marca `needsGeocoding: false` y bloquea indefinidamente a los sellos posteriores en la cola. Además `pendingGeocodingCount()` no se muestra en ninguna pantalla.

5. **Permisos denegados permanentemente y feedback de GPS ausente**
   - **Archivos:** `src/screens/CameraScreen.tsx` (L86–95) y `src/components/CameraHeader.tsx` (L13).
   - **Detalle:** si el usuario rechaza la cámara definitivamente (`permission.canAskAgain === false`), el botón *"Conceder acceso"* vuelve a invocar `requestPermission` sin abrir Ajustes (`Linking.openSettings()`). Si se rechaza la ubicación, `CameraHeader` muestra `"Localizando…"` indefinidamente en vez de indicar que la ubicación está desactivada.

6. **Layout frágil y falta de Safe Area en `PostcardViewerScreen`**
   - **Archivo:** `src/screens/PostcardViewerScreen.tsx` (L74, L78, L109–118).
   - **Detalle:** el botón `close` está en `top: 16` sin `useSafeAreaInsets().top` (quedará bajo la barra de estado / Dynamic Island en iPhone). Los controles `styleRow` (`bottom: bottom + 250`) y `flip` (`bottom: 190`, sin `bottom` inset) usan alturas absolutas fijas que pueden solaparse con la postal en pantallas compactas (iPhone SE/Mini).

7. **Código muerto, duplicación de capas y detalles menores**
   - `HolographicShine.tsx` (L37): `const strength = ...` se calcula y nunca se usa (L51 usa `intensity` directamente).
   - `PostcardBack.tsx` (L12): `const INK = '#3A3633'` sin usar.
   - `storageService.ts` (L37): `getStampsByCountry()` exportada y nunca utilizada (`PassportView` reimplementa `buildSections()`).
   - `offlineQueueService.ts` (L17): `pendingGeocodingCount()` exportada y nunca utilizada.
   - `StampPreviewModal.tsx` (L10) importa `PostcardViewerScreen` desde `../screens/` (dependencia invertida: un componente importa una pantalla).
   - `soundService.ts` (L36–37): llama `void player.seekTo(0); player.play();` sin esperar a `seekTo` (posible condición de carrera en `expo-audio`) y nunca libera los `AudioPlayer` creados.
   - Al pulsar **Descartar** en `StampPreviewModal`, no se elimina el archivo temporal de la cámara.

---

## 3. Posibles Problemas de Rendimiento y Tipado en TypeScript

### A. Rendimiento (UI, GPU, Memoria y Escalabilidad)

| Severidad | Área / Archivo | Problema detectado | Recomendación |
|---|---|---|---|
| **Alta** | `VintagePostmark.tsx` (L63), `VintagePostmarkVariants.tsx` (L70, L218) | **Colisión de IDs SVG**: los IDs de `<Mask>`, `<Path>` y `<ClipPath>` se derivan solo del hash de `seed` o son literales fijos (`uid = 'airborder'`). En `PostcardViewerScreen`, al convivir `InteractivePostcard` y `ExportPostcardCanvas` para el mismo sello, ambos `<Svg>` comparten los mismos IDs, causando artefactos de recorte/máscara y trabajo duplicado. | Usar `useId()` de React (como ya hace `StampPerforatedBorder.tsx`) para prefijar todos los IDs SVG. |
| **Alta** | `PostcardViewerScreen.tsx` (L99–101) | **Lienzo de exportación siempre montado**: `ExportPostcardCanvas` permanece montado en `left: -5000` todo el tiempo (duplicando un `StampCard`, un `PostcardBack`, máscaras SVG y `useFonts`) aunque nunca se exporte. | Montarlo bajo demanda justo antes de capturar o memorizarlo y actualizarlo únicamente cuando se dispare `Compartir`/`Guardar`. |
| **Alta** | `CameraScreen.tsx` (L64), `PassportView.tsx`, `WorldMapView.tsx` | **Fotos a resolución completa usadas como miniaturas**: `takePictureAsync({ quality: 0.85 })` guarda imágenes de cámara completas (12–48 MP) y esas mismas URIs se cargan en pines de 46 px y celdas SVG del pasaporte. Con 30+ sellos puede causar picos altos de RAM / OOM en iOS. | Generar una miniatura (p. ej. 400 px con `expo-image-manipulator`) al guardar o usar `expo-image` con caché y decodificación ajustada al tamaño de contenedor. |
| **Media** | `useDeviceTilt.ts` (L49–66) | **120 resortes por segundo**: `DeviceMotion` corre a 16 ms (~60 Hz) y en cada tick invoca `withSpring` en `tiltX` y `tiltY`, creando y cancelando animaciones continuamente. | Aplicar el filtro paso bajo directamente sobre los `SharedValue` (o un `withTiming` suave de 32–50 ms), reservando `withSpring` para el retorno al centro en `stop()`. |
| **Media** | `PassportView.tsx` (L92–113), `StampPerforatedBorder.tsx` (L68) | **Re-render de lista SVG sin memoización**: `buildPerforatedPath` se recalcula en cada render sin `useMemo`; `StampCard` y las filas de `SectionList` no usan `React.memo`; cada celda crea closures/estilos inline y ejecuta `entering={FadeInDown}`. | Envolver `buildPerforatedPath` en `useMemo`, memoizar `StampCard` y un componente `PassportRow`, y limitar `FadeInDown` o usar `removeClippedSubviews`. |
| **Media** | `PostcardBack.tsx` (L27) | **`useFonts` llamado por instancia de componente**: las fuentes `Caveat` y `Marcellus` se cargan dentro de `PostcardBack` (2 veces por visor) en lugar de una sola vez al iniciar la app, causando parpadeos (FOUT) y re-renders extra. | Mover `useFonts` a `App.tsx` (idealmente coordinado con `expo-splash-screen`). |
| **Media** | `InteractivePostcard.tsx` (L74–109), `StickerDropView.tsx` (L36–62) | **Gestos y reacciones sin memoizar + sombras animadas**: `Gesture.Pan()` y `Gesture.Tap()` se recrean en cada render; `useAnimatedReaction` y `useImperativeHandle` no declaran dependencias; `StickerDropView` anima `shadowOpacity/shadowRadius/shadowOffset` por frame (costoso en GPU iOS e ignorado en Android). | Memoizar gestos con `useMemo`, añadir listas de dependencias a `useAnimatedReaction` / `useImperativeHandle`, y evitar animar `shadowRadius` por frame. |
| **Media** | `WorldMapView.tsx` (L113–133), `clusterStamps.ts` (L17–41) | **`fitAll` resetea el zoom del usuario + clustering $O(N^2)$**: `fitAll()` se dispara en `onMapReady` y cada vez que `located` cambia (p. ej. al volver del visor o al actualizarse la cola offline), robando el encuadre al usuario. Además `clusterStamps` es $O(N^2)$ y usa distancia euclidiana sin factor `cos(lat)`. En `ClusterPin`, `tracksViewChanges` se apaga cuando carga `top`, sin esperar a `below`. | Ejecutar `fitAll` solo una vez en la carga inicial (más un botón explícito de centrar), corregir `cos(lat)` en el clustering y considerar `supercluster` si crece la colección. |
| **Media** | `storageService.ts`, `MainNavigator.tsx` (L42–56), `CameraScreen.tsx` (L31) | **Lectura completa de AsyncStorage en cada cambio de pestaña**: cada cambio de tab vuelve a leer y parsear todo `@postmark_stamps` y `CameraScreen` hace una lectura duplicada independiente. | Centralizar los sellos en un contexto/store en memoria sincronizado con `storageService`, eliminando lecturas redundantes. |
| **Baja** | `CaptureButton.tsx`, `PostcardCard.tsx` | **Dos motores de animación coexistiendo**: usan `Animated` legacy de React Native mientras el resto usa `react-native-reanimated` 4. | Migrar ambos a Reanimated (o reemplazar `PostcardCard` por `InteractivePostcard`). |

### B. Tipado en TypeScript y Seguridad en Runtime

| Categoría | Archivo y línea | Hallazgo |
|---|---|---|
| **Casts inseguros (`as`)** | `src/services/shareService.ts` (L20, L25) y `PostcardActionsBar.tsx` (L15) | `viewRef: RefObject<unknown>` y cast `viewRef as RefObject<never>` al llamar `captureRef`. Debería tiparse como `RefObject<View \| null>`. |
| **Casts inseguros (`as`)** | `src/screens/CameraScreen.tsx` (L68–73) | `place as StampLocation` tras destructuring sobre unión `{ needsGeocoding: false }`. Se resuelve fácilmente separando el caso `if (location)` con narrowing real. |
| **Sin validación runtime** | `src/services/storageService.ts` (L24–25) | `parsed as StampRecord[]` confía ciegamente en el JSON almacenado. Un registro corrupto o de versión anterior puede provocar excepciones en runtime. |
| **Null-safety oculta** | `src/services/storageService.ts` (L49, L51) | `FileSystem.documentDirectory` es `string \| null`, pero `${FileSystem.documentDirectory}stamps/` compila sin error y generaría `"nullstamps/"` si es nulo. Además `split('.').pop()` puede capturar texto inválido si el URI no tiene extensión en el archivo. |
| **Tipos de dominio dispersos y duplicados** | `src/types/stamp.ts`, `PostcardFront.tsx` (L4), `StampPreviewModal.tsx` (L17), `VintagePostmarkVariants.tsx` (L8) | Existen 4 definiciones casi equivalentes: `StampItem`, `StampRecord` (alias idéntico), `StampData` (exportado desde un componente UI) y `PendingCapture`. `PostmarkStyle` está duplicado entre `stamp.ts` y `VintagePostmarkVariants.tsx`. `AnimatedInkStamp.tsx` (L12) extrae props con `Parameters<typeof VintagePostmarkVariant>[0]` en lugar de importar una interfaz explícita. |
| **Tipos imprecisos / JSDoc desfasado** | `src/hooks/useDeviceTilt.ts` (L70), `src/types/stamp.ts` (L19–22), `src/utils/dateFormatter.ts` (L4–8), `src/services/soundService.ts` (L7–9) | `sync = (state: string)` en vez de `AppStateStatus`; comentario JSDoc de `postmarkStyle` quedó encima de `needsGeocoding`; `formatPostalDate` no valida `isNaN(d.getTime())` (devolvería `"NaN undefined NaN"`); `require(...) as number` en lugar de `AudioSource`. |
| **`tsconfig.json` básico** | `postmark-app/tsconfig.json` | Solo habilita `"strict": true`. Activar `noUnusedLocals`, `noUnusedParameters` y `noUncheckedIndexedAccess` habría detectado automáticamente `strength`, `INK` y accesos como `row[0].id` en `PassportView.tsx` (L77). |

---

## 4. Plan Ordenado de Refactorización (Antes de Agregar Features Nuevas)

El objetivo es estabilizar bugs silenciosos, consolidar tipos/estado y eliminar deuda de rendimiento antes de introducir nuevas funcionalidades.

### Fase 0 — Higiene de configuración, tooling y bugs críticos (Prioridad P0 · ✅ Completada)
1. [x] **Corregir `postmark-app/app.json`**: arreglados los textos con mojibake UTF-8 (`cámara`, `convertirás`, `ubicación`).
2. [x] **Limpiar dependencias**: eliminada `expo-av` de `package.json`, instalada peer dependency `expo-asset`, alineadas versiones SDK 57 (`expo`, `expo-location`, `expo-media-library`, `expo-sharing`, `eslint-config-expo`) y validado con `npx expo-doctor` (21/21 checks en verde).
3. [x] **Configurar verificaciones automáticas**: agregados scripts `typecheck` (`tsc --noEmit`) y `lint` (`expo lint`), creada `eslint.config.js`, activadas `noUnusedLocals` y `noUnusedParameters` en `tsconfig.json`, eliminados BOMs UTF-8 y resueltos los 14 errores de ESLint (React 19 hooks/Reanimated) + variables sin usar (`INK`, `strength`).
4. [x] **Arreglar el bug de exportación de notas**:
   - Sincronizada `note` en `PostcardBack` (modo no editable controlado directamente por `stamp.note`, sin placeholder en export).
   - Eliminada `key={`|`}` en `PostcardViewerScreen.tsx` y montado `ExportPostcardCanvas` bajo demanda (`beforeCapture`/`afterCapture`).
5. [x] **Arreglar Safe Area y layout en `PostcardViewerScreen`**: aplicado `useSafeAreaInsets().top` al botón `close` y sustituidas posiciones absolutas fijas (`bottom: 250` / `bottom: 190`) por layout flexbox responsivo.

> **Criterio de salida (verificado):** `npm run typecheck`, `npm run lint`, `npx expo-doctor` (21/21) y `npx expo export --platform ios` en verde.

---

### Fase 1 — Modelo de datos, estado centralizado y servicios robustos (Prioridad P1 · ✅ Completada)
1. [x] **Unificar tipos en `src/types/stamp.ts`**:
   - Única fuente de verdad para `PostmarkStyle`, `StampLocation`, `StampItem`, `StampPatch`, `DraftStamp` y `PendingCapture` (eliminados `StampRecord` y `StampData` en `PostcardFront`).
   - Exportada `PostmarkProps` desde `VintagePostmarkVariants.tsx`, tipado `AppStateStatus` en `useDeviceTilt.ts` y protegida `formatPostalDate` ante fechas inválidas.
2. [x] **Centralizar constantes y sistema de diseño (`src/theme/tokens.ts` y `src/constants/location.ts`)**:
   - Unificados `UNKNOWN_LOCATION`, `EMPTY_LOCATION`, paleta `COLORS` y fuentes `FONTS` con fallback por plataforma (`Platform.select` para serif/mono en Android e iOS).
3. [x] **Endurecer servicios**:
   - `storageService.ts`: comprobación de `documentDirectory !== null`, sanitización de extensión (`extractImageExtension`), type guard en runtime (`isValidStampItem`) al leer JSON de `AsyncStorage` y eliminación de exports muertos (`getStampsByCountry`, `getStamps`, `updateStampNote`).
   - `locationService.ts` + `offlineQueueService.ts`: error tipado `NoGeocodeResultsError` para limpiar `needsGeocoding: false` y continuar la cola sin bloquearse ante ubicaciones sin dirección.
   - `soundService.ts`: `await player.seekTo(0)` antes de `player.play()`, tipado `AudioSource` sin casts y `releaseSounds()`.
   - `shareService.ts` + `PostcardActionsBar.tsx` + `CameraScreen.tsx`: eliminados los casts `RefObject<unknown>`, `as RefObject<never>` y `as StampLocation`.
4. [x] **Introducir estado centralizado `StampsProvider` (`useStamps` en `src/context/StampsContext.tsx`)**:
   - Estampillas en memoria sincronizadas con `storageService` y `offlineQueueService`, eliminando el re-fetch en cada cambio de tab en `MainNavigator` y la lectura duplicada en `CameraScreen`.

> **Criterio de salida (verificado):** cero casts `as` inseguros en `src/`, una sola lectura inicial de `AsyncStorage`, cola offline inmune a `NoGeocodeResultsError`, `npm run typecheck`, `npm run lint` y `npx expo export --platform ios` en verde.

---

### Fase 2 — Cierre de flujos incompletos y consistencia UX (Prioridad P1 · ✅ Completada)
1. [x] **Corregir flujo de vista previa (`StampPreviewModal`)**:
   - Propagados los cambios de `note`, `postmarkStyle` e `isFavorite` desde `PostcardViewerScreen` (`onDraftChange`) al borrador antes de pulsar **Coleccionar**.
   - Estado reseteado automáticamente por captura (`StampPreviewContent` con `key`), foto temporal eliminada al descartar (`discardTempImage`).
   - `PostcardCard` pasa `editable={false}` a `PostcardBack` y se rompió el import inverso `components -> screens` mediante `renderViewer` desde `CameraScreen`.
2. [x] **Permisos y estados vacíos reales**:
   - `CameraScreen` detecta `canAskAgain === false` y ofrece *"Abrir Ajustes"* (`Linking.openSettings()`).
   - `CameraHeader` distingue `pending`/`granted`/`denied`, muestra `"Sin ubicación"` si el GPS fue denegado y permite abrir Ajustes al tocarlo.
3. [x] **Resolver funcionalidades a medias y datos sintéticos**:
   - UI completa de `isFavorite`: botón corazón con háptico en `PostcardViewerScreen`, insignia de favorito y filtro *"Favoritos (N)"* en `PassportView`.
   - Indicador discreto de `pendingGeocodingCount` derivado en `StampsContext` y mostrado en `PassportView` y `WorldMapView`.
   - Tarifas postales coherentes con el país (`src/utils/stampDenomination.ts` usando `isoCountryCode` con fallback neutro) y tabla de ciudades IATA conocidas + `'INT'` para ubicación desconocida en `VintagePostmarkVariants.tsx`.

> **Criterio de salida (verificado):** ninguna edición se pierde en el flujo de captura/vista previa, permisos permanentes dirigidos a Ajustes, `npm run typecheck`, `npm run lint` y `npx expo export --platform ios` en verde.

---

### Fase 3 — Optimización de rendimiento, gráficos y animaciones (Prioridad P2 · ✅ Completada)
1. [x] **Erradicar colisiones SVG y memoizar renderizado**:
   - Migrados todos los IDs SVG en `VintagePostmark`, `CustomsPostmark`, `AirMailPostmark` y `AirMailBorder` a `useId()`.
   - Memoizados `buildPerforatedPath` (`useMemo`), `StampPerforatedBorder`, `StampCard`, `VintagePostmark`, `VintagePostmarkVariant`, `AirMailBorder` y `PassportRow` (con `removeClippedSubviews` en `SectionList`).
2. [x] **Cargar fuentes en el root (`App.tsx`)**: creada `FontsProvider`/`useAppFonts` (`src/context/FontsContext.tsx`) y eliminada la llamada por instancia a `useFonts` en `PostcardBack`.
3. [x] **Optimizar sensores y animaciones**:
   - `useDeviceTilt.ts`: filtro EMA directo a 60 Hz sin disparar 120 `withSpring`/seg; constantes `MAX_TILT_X`/`MAX_TILT_Y` compartidas con `HolographicShine`.
   - `InteractivePostcard.tsx`: gestos `Pan`/`Tap` memoizados en `useMemo` y dependencias explícitas en `useAnimatedReaction` y `useImperativeHandle`.
   - `StickerDropView.tsx`: callback `impact` estabilizado, dependencias explícitas y animación GPU sin recalcular `shadowRadius` por frame.
   - `CaptureButton.tsx` y `PostcardCard.tsx` migrados a `react-native-reanimated` (motor único en todo el proyecto).
4. [x] **Optimizar imágenes y mapa**:
   - Generación automática de miniaturas JPEG de 400 px (`thumbnailUri` con `expo-image-manipulator`, limpieza al borrar y fallback a `imageUri`) usadas en `PassportView` y `WorldMapView`.
   - `WorldMapView`: `fitAll()` solo en el primer `onMapReady` (preserva el zoom del usuario) + botón flotante *Ver todos*, y tracking de carga de ambas imágenes en `ClusterPin`.
   - `clusterStamps.ts`: distancia ajustada por `cos(lat)` para evitar distorsión en latitudes altas.

> **Criterio de salida (verificado):** cero colisiones de IDs SVG, un único motor de animaciones, miniaturas ligeras en listas/mapa, `npm run typecheck`, `npm run lint`, `npx expo-doctor` (21/21) y `npx expo export --platform ios` en verde.

---

### Fase 4 — Pruebas automatizadas, validación en dispositivo y orden del repo (Prioridad P2 · ✅ Automatización y docs completadas; pendiente QA en iPhone físico)
1. [x] **Pruebas unitarias (`jest-expo`)**: 8 suites y 25 tests en verde (`npm test`) cubriendo `coordinateFormatter`, `dateFormatter`, `seededRandom`, `stampDenomination`, `iataCode`, `clusterStamps`, `storageService` y `offlineQueueService`.
2. [ ] **Sesión de validación en iPhone físico (Expo Go / Dev Build)**:
   - Checklist paso a paso documentada en `README.md` (cámara, permisos, GPS offline → reconexión, giroscopio/brillo, audio en modo silencio, exportación PNG con nota editada, guardado en Fototeca y clusters en mapa).
   - Evaluar migración fuera de `expo-file-system/legacy` y `expo-media-library/legacy` tras validar en dispositivo.
3. [x] **Gobernanza del repositorio**:
   - `PostMark/` (SwiftUI) documentado explícitamente en `README.md` como prototipo histórico de referencia (Fases 1–2).
   - `postmark-app/AGENTS.md` y `README.md` actualizados para reflejar la navegación real (`MainNavigator.tsx`), proveedores (`StampsProvider`, `FontsProvider`), tokens, miniaturas y scripts (`typecheck`, `lint`, `test`).

> **Criterio de salida (verificado en entorno de desarrollo):** `npm test` (25/25), `npm run typecheck`, `npm run lint`, `npx expo-doctor` (21/21) y `npx expo export --platform ios` en verde. Listo para prueba en dispositivo físico y desarrollo de nuevas features.
