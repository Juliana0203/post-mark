# 📮 PostMark
> *El pasaporte interactivo donde tus viajes se convierten en estampillas y postales vivas.*

PostMark captura momentos de viaje en tiempo real y los transforma en **estampillas de colección** y **postales de doble cara**, certificadas con la geolocalización exacta del lugar y un matasellos vintage. Las creaciones se guardan en un **pasaporte digital**, se ubican en un **mapa de recuerdos** y se pueden **compartir** como imagen.

El repositorio contiene dos implementaciones:

| Carpeta | Descripción | Estado |
|---|---|---|
| [`postmark-app/`](./postmark-app) | **App principal**: React Native + Expo + TypeScript. Se prueba en un iPhone con Expo Go desde Windows, Linux o macOS. | Fases 1 a 5 implementadas |
| [`PostMark/`](./PostMark) y [`PostMark.xcodeproj/`](./PostMark.xcodeproj) | Prototipo nativo iOS en SwiftUI (Fases 1 y 2): captura, geolocalización, SwiftData, estampilla perforada, matasellos y postal reversible. | Fases 1 y 2; no compilado en este entorno |

Este documento describe principalmente la app Expo. El prototipo SwiftUI se resume al final.

---

## ✨ Roadmap y estado

- [x] **Fase 1: Captura y geolocalización.** Cámara a pantalla completa, GPS de alta precisión, geocodificación inversa (lugar, ciudad, país), háptica y vista previa antes de guardar.
- [x] **Fase 2: Motor gráfico.** Estampilla con borde perforado (SVG), matasellos vintage con tinta desgastada y ondas de cancelación, y postal reversible.
- [x] **Fase 3: Física y parallax.** Volteo 3D por gesto, inclinación con giroscopio, brillo especular dinámico y coreografía háptica.
- [x] **Fase 4: Pasaporte y cartografía.** Álbum por países, mapa de recuerdos con pines de estampilla y navegación por pestañas.
- [x] **Fase 5: Exportar y compartir.** Captura PNG en alta resolución, menú nativo de compartir y guardado en Fotos.

> **Nota de validación:** el código se desarrolló sin acceso a un iPhone. Pasa `tsc --noEmit` en modo estricto y `expo export --platform ios`, pero la cámara, el GPS, el giroscopio, los hápticos, el mapa, el compartir y el guardado en Fotos están **pendientes de probar en un dispositivo físico**.

---

## 🛠️ Requisitos

- Node.js 20 o superior (probado con 24) y npm.
- **Expo Go** actualizado en el iPhone. El proyecto usa Expo SDK 57, así que Expo Go debe ser una versión compatible.
- iPhone físico: la cámara, el GPS y el giroscopio requieren hardware real.
- El iPhone y el ordenador deben estar en la misma red Wi-Fi.

## 🚀 Puesta en marcha

```bash
git clone https://github.com/Juliana0203/PostMark.git
cd PostMark/postmark-app
npm install
npx expo start
```

Escanea el código QR con la cámara del iPhone y ábrelo con **Expo Go**. Concede los permisos de cámara, ubicación y (al guardar) fototeca.

Comprobaciones útiles (desde `postmark-app/`):

```bash
npm run typecheck                                  # tipado estricto (tsc --noEmit)
npm run lint                                       # ESLint (eslint-config-expo)
npm test                                           # pruebas unitarias (jest-expo)
npx expo-doctor                                    # valida dependencias y configuración SDK 57
npx expo export --platform ios --output-dir /tmp/x # verifica que el bundle compila
```

---

## 📱 Cómo se usa

1. **Cámara:** apunta y pulsa el obturador (doble anillo). Vibra, toma la foto y obtiene la ubicación en ese instante. El encabezado muestra la ciudad actual en vivo (o `"Sin ubicación"` con acceso a Ajustes si se denegó el GPS) y el número de sellos guardados.
2. **Vista previa:** alterna entre **Estampilla** (foto perforada con su matasellos y foil holográfico) y **Postal**. "Abrir visor interactivo" permite editar la nota, elegir estilo de matasellos o marcar favorito antes de pulsar **Coleccionar** (los cambios se conservan al guardar). **Descartar** limpia la foto temporal.
3. **Pasaporte:** álbum agrupado por país con miniaturas ligeras (400 px), filtro **Favoritos**, indicador de sellos pendientes de conexión offline, toque para abrir postal y pulsación larga para eliminar.
4. **Mapa:** cada recuerdo es un pin con miniatura; los pines cercanos se agrupan en pilas `xN` con distancia ajustada por `cos(lat)`. Incluye botón para re-encuadrar todos los recuerdos sin perder tu zoom al volver de una postal.
5. **Visor de postal:** desliza para voltear, inclina el teléfono para ver el brillo, escribe una nota en el dorso, elige estilo de matasellos, marca como favorito y usa **Compartir** o **Guardar en Fotos**.

---

## 🧱 Fases en detalle

### Fase 1 — Captura y geolocalización
- `CameraScreen` usa `CameraView` de `expo-camera`, maneja permisos permanentemente denegados (`Linking.openSettings()`) y dispara foto (`quality: 0.85`) + GPS en paralelo.
- `locationService` pide permiso en tiempo de ejecución, lee la posición con precisión alta y resuelve lugar, ciudad, país y código ISO con `reverseGeocodeAsync`. Distingue fallos de red (`needsGeocoding: true`) de ausencia permanente de dirección (`NoGeocodeResultsError`).
- Sin permiso de ubicación la captura continúa con `EMPTY_LOCATION` (`0, 0`). El resto de la app trata ese valor como "sin ubicación": no muestra coordenadas falsas ni dibuja el pin en el mapa.
- `storageService` copia la imagen a `documentDirectory/stamps/`, genera una miniatura JPEG de 400 px (`expo-image-manipulator`), valida registros en runtime al leer de AsyncStorage (`@postmark_stamps`) y serializa escrituras.

### Fase 2 — Motor gráfico (SVG)
- **`StampPerforatedBorder`:** contorno rectangular memoizado con muescas semicirculares simétricas; recorta la foto con `ClipPath` (`useId()`).
- **`StampCard`:** estampilla memoizada con margen de papel, filete interior de 1 px y pie `POSTMARK • PAÍS` con tarifa postal coherente según `isoCountryCode` (`utils/stampDenomination.ts`).
- **`VintagePostmark` / `VintagePostmarkVariants`:** 3 estilos (*Clásico*, *Aduana* con códigos IATA conocidos en `utils/iataCode.ts`, y *Par Avion*) con desgaste determinista e IDs SVG únicos mediante `useId()`.
- **`PostcardFront` / `PostcardBack` / `PostcardCard`:** frente con marco blanco y destino en serif; dorso con división central, nota de viaje sincronizada con el lienzo de exportación, líneas de dirección, estampilla inclinada y matasellos superpuesto.

### Fase 3 — Física, giroscopio y háptica
- **`InteractivePostcard`:** `Gesture.Pan` + `Gesture.Tap` memoizados (Gesture Handler) y Reanimated 4 (`perspective: 1200`, `backfaceVisibility: 'hidden'`).
- **`useDeviceTilt`:** `DeviceMotion` a 60 Hz con filtro EMA directo (`MAX_TILT_X` ±6°, `MAX_TILT_Y` ±8°, `glarePosition` 0–100). Se suscribe solo cuando la postal está activa y la app en primer plano.
- **`PostcardSheenOverlay`:** banda de luz `rgba(255,255,255,0.18)` que se mueve en sentido opuesto a la inclinación.
- **`AnimatedInkStamp` / `StickerDropView`:** animaciones Reanimated con sonido + háptica al impactar (`soundService`).

### Fase 4 — Pasaporte, mapa y estado centralizado
- **`StampsProvider` (`src/context/StampsContext.tsx`)** y **`FontsProvider` (`src/context/FontsContext.tsx`)**: estado en memoria sincronizado con `storageService` y `offlineQueueService` (sin lecturas redundantes de AsyncStorage al cambiar de pestaña) y carga única de fuentes en la raíz.
- **`PassportView`:** fondo papel, secciones por país, filas memoizadas en 2 columnas, filtro de favoritos e insignia de sellos pendientes offline.
- **`WorldMapView`:** `react-native-maps` con clusters ajustados por `cos(lat)`, encuadre inicial único (preserva el zoom del usuario) + botón flotante *Ver todos*.
- **`MainNavigator`:** barra flotante con Cámara, Pasaporte y Mapa; solo la pestaña activa está montada.

### Fase 5 — Exportar y compartir
- **`shareService`:** `captureViewAsImage` (PNG temporal ×3 con `react-native-view-shot`), `sharePostcardImage` (`expo-sharing`) y `saveToPhotoLibrary` (`expo-media-library`, solo permiso de escritura).
- **`ExportPostcardCanvas`:** lienzo apaisado 700×340 montado bajo demanda únicamente durante la captura (`beforeCapture`/`afterCapture`), reflejando siempre la nota y estilo vigentes.
- **`PostcardActionsBar`:** botones **Compartir** y **Guardar en Fotos** con estado de carga, bloqueo de doble pulsación, acceso a Ajustes si se rechaza el permiso y limpieza del PNG temporal.

---

## 🗂️ Estructura de `postmark-app/`

```text
postmark-app/
├── App.tsx                         # Raíz: GestureHandler + SafeArea + FontsProvider + StampsProvider
├── app.json                        # Permisos y plugins de Expo SDK 57
├── eslint.config.js                # Configuración plana de ESLint (eslint-config-expo)
└── src/
    ├── constants/location.ts       # UNKNOWN_LOCATION, EMPTY_LOCATION
    ├── theme/tokens.ts             # Paleta COLORS y tipografías multiplataforma FONTS
    ├── types/stamp.ts              # StampLocation, StampItem, StampPatch, DraftStamp, PendingCapture, PostmarkStyle
    ├── context/
    │   ├── FontsContext.tsx        # Carga única de Caveat y Marcellus
    │   └── StampsContext.tsx       # Estado global de estampillas + cola offline
    ├── services/
    │   ├── locationService.ts      # Permisos, GPS, geocodificación inversa, NoGeocodeResultsError
    │   ├── offlineQueueService.ts  # Cola offline con NetInfo
    │   ├── storageService.ts       # Imágenes + miniaturas 400 px + AsyncStorage validado (CRUD)
    │   ├── shareService.ts         # Captura PNG, compartir, guardar en Fotos
    │   ├── soundService.ts         # Audio (expo-audio) + háptica
    │   └── __tests__/              # Pruebas unitarias de servicios
    ├── hooks/useDeviceTilt.ts      # Inclinación suavizada del dispositivo
    ├── navigation/MainNavigator.tsx
    ├── screens/
    │   ├── CameraScreen.tsx
    │   ├── PassportView.tsx
    │   ├── WorldMapView.tsx
    │   └── PostcardViewerScreen.tsx
    ├── components/
    │   ├── CameraHeader.tsx, CaptureButton.tsx, StampPreviewModal.tsx
    │   ├── stamps/    StampPerforatedBorder, StampCard, VintagePostmark,
    │   │              VintagePostmarkVariants, AnimatedInkStamp, HolographicShine, StickerDropView
    │   └── postcards/ PostcardFront, PostcardBack, PostcardCard, InteractivePostcard,
    │                  PostcardSheenOverlay, ExportPostcardCanvas, PostcardActionsBar
    └── utils/
        ├── clusterStamps.ts, coordinateFormatter.ts, dateFormatter.ts
        ├── iataCode.ts, seededRandom.ts, stampDenomination.ts
        └── __tests__/              # Pruebas unitarias de utilidades
```

## 🧩 Modelo de datos

```ts
type PostmarkStyle = 'classic' | 'customs' | 'airmail';

interface StampLocation {
  latitude: number; longitude: number; altitude?: number | null;
  placeName?: string | null; city: string; country: string; isoCountryCode?: string | null;
}

interface StampItem {
  id: string; timestamp: string /* ISO */; imageUri: string; thumbnailUri?: string;
  location: StampLocation; isFavorite: boolean; note?: string;
  needsGeocoding?: boolean; postmarkStyle?: PostmarkStyle;
}
```

Las fotos viven en `documentDirectory/stamps/<id>.<ext>` (con miniatura `<id>_thumb.jpg`) y el listado (más reciente primero) en AsyncStorage bajo `@postmark_stamps`. Todo es local: no hay servidor ni cuenta.

## 🔐 Permisos

| Permiso | Cuándo se pide | Texto |
|---|---|---|
| Cámara | Al abrir la app | "PostMark necesita acceso a tu cámara para capturar los momentos que convertirás en estampillas y postales de viaje." |
| Ubicación (en uso) | Al abrir la app | "PostMark utiliza tu ubicación en tiempo real para certificar y registrar el lugar exacto en el matasellos de tu estampilla." |
| Fotos (solo escritura) | Al pulsar "Guardar en Fotos" | "PostMark guarda tus postales en tu fototeca." |

## 📦 Tecnologías

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (`strict`) · `expo-camera` · `expo-location` · `expo-haptics` · `expo-file-system` · `expo-image-manipulator` · `expo-audio` · `expo-font` · `expo-sensors` · `expo-linear-gradient` · `expo-sharing` · `expo-media-library` · `react-native-svg` · `react-native-reanimated` 4 + `react-native-worklets` · `react-native-gesture-handler` · `react-native-maps` · `react-native-view-shot` · `@react-native-async-storage/async-storage` · `@react-native-community/netinfo` · `jest-expo` · `eslint-config-expo`.

## ✅ Checklist de validación en iPhone físico

Antes de publicar o añadir features nuevas, verificar en un iPhone real con Expo Go o Development Build:

- [ ] **Permisos:** aceptar y rechazar cámara/ubicación (confirmar que textos en español se leen sin caracteres corruptos y que el rechazo permanente abre Ajustes).
- [ ] **Captura y vista previa:** tomar foto, abrir el visor interactivo desde la vista previa, escribir una nota, cambiar estilo a *Par Avion*, marcar favorito, cerrar visor y pulsar **Coleccionar** — verificar que todo se guarda y aparece la animación `StickerDropView` en el Pasaporte.
- [ ] **Audio y háptica:** probar obturador, volteo de postal y golpe de sello con el interruptor físico de silencio activado (y sin pausar música en segundo plano).
- [ ] **Física y brillo:** comprobar dirección natural del volteo 3D, inclinación 2.5D y reflejo `PostcardSheenOverlay` / `HolographicShine`.
- [ ] **Exportación PNG:** editar una nota en una postal existente y pulsar **Compartir** y **Guardar en Fotos** — verificar que el PNG exportado incluye la nota recién escrita y el estilo de matasellos seleccionado sin artefactos SVG.
- [ ] **Modo offline → online:** activar modo avión, tomar 1–2 fotos, comprobar la insignia de sellos pendientes, desactivar modo avión y verificar que ciudad/país se resuelven solos.
- [ ] **Mapa y clusters:** acercar/alejar pines agrupados, abrir/cerrar una postal verificando que el zoom no se resetea y probar el botón flotante *Ver todos*.

## ⚠️ Limitaciones conocidas

- Sin probar todavía en dispositivo físico (ver checklist arriba).
- El modo de mezcla `multiply` del matasellos no existe en React Native; se simula con opacidad.
- El signo de los giros del gesto y del brillo del giroscopio puede requerir ajuste fino tras la primera prueba real.
- Los pines del mapa muestran la miniatura con marco, no el borde perforado SVG completo.
- No hay captura de micro-video ("Live Motion") en la versión Expo.
- Guardar en Fotos desde Expo Go puede requerir un build de desarrollo si iOS restringe los permisos de fototeca.

---

## 🍎 Prototipo histórico SwiftUI (`PostMark/`)

Implementación paralela inicial (archivada como referencia en Fases 1 y 2) en Swift 5.9+ / iOS 17+ con SwiftData, AVFoundation y CoreLocation. No ha recibido las actualizaciones de Fases 3–5 ni la refactorización de `postmark-app/`. Para abrirla se requiere macOS con Xcode 15+: `open PostMark.xcodeproj`.
## Remasterización sensorial

- **HolographicShine**: foil dorado/tornasol sobre la estampilla (vista previa) que se desplaza y rota con la inclinación (`useDeviceTilt`).
- **`soundService`**: `playStampThud` (Heavy), `playPaperRustle` (Light) y `playShutterClick` (Medium), cada uno con su sonido y háptico. Usa **`expo-audio`** porque `expo-av` ya no existe en Expo SDK 57. Los WAV de `assets/sounds` están sintetizados y se pueden reemplazar por otros.
- **`StickerDropView`**: al coleccionar, la app salta al Pasaporte y la nueva estampilla cae (escala 1.15 → 1, sombra → suave, resorte muy amortiguado) con el golpe de sello al impactar.
- Sin probar en dispositivo; la intensidad del foil puede requerir ajuste.

## Caligrafía y matasellos multiestilo

- **Fuentes**: `@expo-google-fonts/caveat` (nota manuscrita en tinta añil `#1A365D`) y `@expo-google-fonts/marcellus` (encabezado editorial), cargadas con `useFonts` en `PostcardBack`.
- **`VintagePostmarkVariants`**: 3 estilos de matasellos en SVG con desgaste de tinta irregular: *Clásico* (anillos + ondas), *Aduana* (octágono con código IATA ficticio derivado de la ciudad) y *Par Avion* (sello con franjas azul marino/burdeos + franjas en los bordes superior e inferior de la postal).
- El estilo se elige en el visor (selector bajo la postal), se guarda en `StampItem.postmarkStyle` y se refleja también en la imagen exportada.
- Sin probar en dispositivo.

## Modo offline y agrupación en el mapa

- **`offlineQueueService`**: si la geocodificación inversa falla por falta de red al capturar, la estampilla se guarda con sus coordenadas y `needsGeocoding: true` (ciudad/país "Ubicación Desconocida"). Con `@react-native-community/netinfo` se detecta la reconexión y se completan automáticamente ciudad y país en el almacenamiento local (AsyncStorage); el álbum y el mapa se refrescan solos.
- **Clusters en `WorldMapView`** (`utils/clusterStamps`): los sellos cercanos (proporcional al zoom) se agrupan en un pin con forma de pila de estampillas y una insignia "xN". Al tocarlo, la cámara hace zoom animado para desplegarlos; en zoom máximo se muestran sueltos.
- Sin probar en dispositivo.
