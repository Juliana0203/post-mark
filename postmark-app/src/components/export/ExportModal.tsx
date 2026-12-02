import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Rect } from 'react-native-svg';
import {
  captureViewAsImage,
  discardTempImage,
  saveImagesToPhotoLibrary,
  sharePostcardImage,
} from '../../services/shareService';
import { COLORS, FONTS } from '../../theme/tokens';
import type { DraftStamp } from '../../types/stamp';
import {
  EXPORT_PIXEL_RATIO,
  PRINT_EXPORT_SIZE,
  SOCIAL_EXPORT_SIZE,
  STAMP_EXPORT_SIZE,
  type ExportFormat,
  type StampExportBackground,
} from '../../utils/exportSpecs';
import {
  PrintReadyBackExport,
  PrintReadyFrontExport,
  PrintReadyPostcardExport,
  SocialPostcardExport,
  StampOnlyExport,
} from './ExportTemplates';

interface Props {
  visible: boolean;
  stamp: DraftStamp;
  initialFormat?: ExportFormat;
  onClose: () => void;
}

type ExportAction = 'share' | 'save';
type PrintSide = 'front' | 'back';

const FORMAT_OPTIONS: {
  id: ExportFormat;
  title: string;
  subtitle: string;
  icon: 'pricetag-outline' | 'phone-portrait-outline' | 'print-outline';
}[] = [
  {
    id: 'stamp',
    title: 'Solo Estampilla',
    subtitle: 'Sticker PNG transparente o papel adhesivo crema (960×1200)',
    icon: 'pricetag-outline',
  },
  {
    id: 'social',
    title: 'Postal para Redes / WhatsApp',
    subtitle: 'Anverso y reverso vertical en 1080×1920 px',
    icon: 'phone-portrait-outline',
  },
  {
    id: 'print',
    title: 'Postal Lista para Imprimir',
    subtitle: 'Anverso + Reverso HD · 10×15 cm (4×6") a 300 DPI',
    icon: 'print-outline',
  },
];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Patrón sutil de cuadrícula para evidenciar transparencia PNG en la vista previa. */
function TransparencyBackdrop({ width, height }: { width: number; height: number }) {
  const cell = 12;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height} fill="#F3EFE8" />
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) =>
          (r + c) % 2 === 0 ? (
            <Rect key={`${r}-${c}`} x={c * cell} y={r * cell} width={cell} height={cell} fill="#E4DED3" />
          ) : null,
        ),
      )}
    </Svg>
  );
}

/**
 * Estudio de Exportación Dual: permite elegir formato digital o impreso a 300 DPI,
 * previsualizar el resultado en vivo y compartir por internet o guardar en Fotos.
 */
export function ExportModal({ visible, stamp, initialFormat = 'social', onClose }: Props) {
  const { bottom } = useSafeAreaInsets();
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [stampBg, setStampBg] = useState<StampExportBackground>('transparent');
  const [printShareSide, setPrintShareSide] = useState<PrintSide>('front');
  const [busyAction, setBusyAction] = useState<ExportAction | null>(null);
  const [offscreenMounted, setOffscreenMounted] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setFormat(initialFormat);
      setFeedback(null);
    }
  }

  const stampRef = useRef<View>(null);
  const socialRef = useRef<View>(null);
  const printFrontRef = useRef<View>(null);
  const printBackRef = useRef<View>(null);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4200);
    return () => clearTimeout(t);
  }, [feedback]);

  const selectFormat = useCallback((next: ExportFormat) => {
    Haptics.selectionAsync().catch(() => undefined);
    setFormat(next);
    setFeedback(null);
  }, []);

  const captureCurrentFormat = useCallback(
    async (action: ExportAction): Promise<string[]> => {
      setOffscreenMounted(true);
      try {
        // Permite que imágenes, SVG y fuentes se pinten completamente fuera de pantalla.
        await sleep(240);
        if (format === 'stamp') {
          const uri = await captureViewAsImage(stampRef, STAMP_EXPORT_SIZE, EXPORT_PIXEL_RATIO);
          return [uri];
        }
        if (format === 'social') {
          const uri = await captureViewAsImage(socialRef, SOCIAL_EXPORT_SIZE, EXPORT_PIXEL_RATIO);
          return [uri];
        }
        // En modo impresión: "Guardar en Fotos" exporta ambas caras HD; "Enviar" comparte la cara elegida.
        if (action === 'save') {
          const frontUri = await captureViewAsImage(printFrontRef, PRINT_EXPORT_SIZE, EXPORT_PIXEL_RATIO);
          const backUri = await captureViewAsImage(printBackRef, PRINT_EXPORT_SIZE, EXPORT_PIXEL_RATIO);
          return [frontUri, backUri];
        }
        const targetRef = printShareSide === 'front' ? printFrontRef : printBackRef;
        const uri = await captureViewAsImage(targetRef, PRINT_EXPORT_SIZE, EXPORT_PIXEL_RATIO);
        return [uri];
      } finally {
        setOffscreenMounted(false);
      }
    },
    [format, printShareSide],
  );

  const handleAction = useCallback(
    async (action: ExportAction) => {
      if (lockRef.current) return;
      lockRef.current = true;
      setBusyAction(action);
      setFeedback(null);
      const tempUris: string[] = [];

      try {
        const captured = await captureCurrentFormat(action);
        tempUris.push(...captured);

        if (action === 'share') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          const title =
            format === 'stamp'
              ? 'Compartir estampilla PostMark'
              : format === 'social'
                ? 'Compartir postal PostMark'
                : printShareSide === 'front'
                  ? 'Compartir anverso HD PostMark'
                  : 'Compartir reverso HD PostMark';
          const opened = await sharePostcardImage(captured[0], title);
          if (!opened) setFeedback('Este dispositivo no permite abrir la hoja de compartir.');
        } else {
          const result = await saveImagesToPhotoLibrary(captured);
          if (result === 'saved') {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
            if (format === 'print') {
              setFeedback('Anverso y reverso guardados en Fotos · Listos para imprimir en 10×15 cm (4×6") a 300 DPI.');
            } else if (format === 'stamp') {
              setFeedback('Estampilla HD guardada en Fotos · Lista para imprimir o usar como sticker.');
            } else {
              setFeedback('Postal digital guardada en Fotos · Lista para compartir o imprimir en 10×15 cm (4×6").');
            }
          } else if (result === 'denied') {
            Alert.alert(
              'Permiso necesario',
              'PostMark necesita permiso para guardar las imágenes en tu fototeca. Actívalo en Ajustes.',
              [
                { text: 'Ahora no', style: 'cancel' },
                { text: 'Abrir Ajustes', onPress: () => void Linking.openSettings() },
              ],
            );
          } else {
            setFeedback('No se pudieron guardar las imágenes en Fotos.');
          }
        }
      } catch {
        setFeedback('No se pudo renderizar el archivo de exportación. Inténtalo de nuevo.');
      } finally {
        for (const uri of tempUris) {
          void discardTempImage(uri);
        }
        lockRef.current = false;
        setBusyAction(null);
      }
    },
    [captureCurrentFormat, format, printShareSide],
  );

  // Escalas exactas de vista previa en vivo para que quepan sin recorte en el sheet.
  const stampPreviewScale = 0.44;
  const socialPreviewScale = 0.3;
  const printPreviewScale = 0.24;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={busyAction ? undefined : onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={busyAction ? undefined : onClose} />

        <View style={[styles.sheet, { paddingBottom: bottom + 18 }]}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Estudio de Exportación</Text>
              <Text style={styles.subtitle}>Digital en HD o listo para imprenta (300 DPI)</Text>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              disabled={busyAction !== null}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Cerrar estudio de exportación"
            >
              <Ionicons name="close" size={20} color={COLORS.inkDark} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Vista Previa en Vivo */}
            <View style={styles.previewStage}>
              {format === 'stamp' ? (
                <View
                  style={[
                    styles.previewBox,
                    {
                      width: STAMP_EXPORT_SIZE.width * stampPreviewScale,
                      height: STAMP_EXPORT_SIZE.height * stampPreviewScale,
                    },
                  ]}
                >
                  {stampBg === 'transparent' ? (
                    <TransparencyBackdrop
                      width={STAMP_EXPORT_SIZE.width * stampPreviewScale}
                      height={STAMP_EXPORT_SIZE.height * stampPreviewScale}
                    />
                  ) : null}
                  <View style={[styles.scaledInner, { transform: [{ scale: stampPreviewScale }] }]}>
                    <StampOnlyExport stamp={stamp} background={stampBg} />
                  </View>
                </View>
              ) : format === 'social' ? (
                <View
                  style={[
                    styles.previewBox,
                    {
                      width: SOCIAL_EXPORT_SIZE.width * socialPreviewScale,
                      height: SOCIAL_EXPORT_SIZE.height * socialPreviewScale,
                    },
                  ]}
                >
                  <View style={[styles.scaledInner, { transform: [{ scale: socialPreviewScale }] }]}>
                    <SocialPostcardExport stamp={stamp} />
                  </View>
                </View>
              ) : (
                <View style={styles.printPreviewRow}>
                  {(['front', 'back'] as const).map((side) => {
                    const active = printShareSide === side;
                    const pw = PRINT_EXPORT_SIZE.width * printPreviewScale;
                    const ph = PRINT_EXPORT_SIZE.height * printPreviewScale;
                    return (
                      <Pressable
                        key={side}
                        style={styles.printPreviewCol}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => undefined);
                          setPrintShareSide(side);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={side === 'front' ? 'Seleccionar cara 1 anverso' : 'Seleccionar cara 2 reverso'}
                      >
                        <View style={[styles.previewBox, active && styles.previewBoxActive, { width: pw, height: ph }]}>
                          <View style={[styles.scaledInner, { transform: [{ scale: printPreviewScale }] }]}>
                            {side === 'front' ? (
                              <PrintReadyFrontExport stamp={stamp} />
                            ) : (
                              <PrintReadyBackExport stamp={stamp} />
                            )}
                          </View>
                        </View>
                        <Text style={[styles.printSideLabel, active && styles.printSideLabelActive]}>
                          {side === 'front' ? 'Cara 1 · Anverso' : 'Cara 2 · Reverso'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {format === 'stamp' ? (
                <View style={styles.bgPills}>
                  {(
                    [
                      { id: 'transparent', label: 'Fondo transparente' },
                      { id: 'cream', label: 'Papel crema' },
                    ] as const
                  ).map((opt) => {
                    const selected = stampBg === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        style={[styles.bgPill, selected && styles.bgPillActive]}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => undefined);
                          setStampBg(opt.id);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text style={[styles.bgPillText, selected && styles.bgPillTextActive]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : format === 'print' ? (
                <Text style={styles.printHint}>
                  {'Guardar en Fotos descarga ambas caras HD (10×15 cm · 4×6"). Toca una cara para enviarla individualmente.'}
                </Text>
              ) : null}
            </View>

            {/* Selector de Formato */}
            <View style={styles.formatList}>
              {FORMAT_OPTIONS.map((option) => {
                const selected = format === option.id;
                return (
                  <Pressable
                    key={option.id}
                    style={[styles.formatCard, selected && styles.formatCardActive]}
                    onPress={() => selectFormat(option.id)}
                    disabled={busyAction !== null}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                  >
                    <View style={[styles.formatIcon, selected && styles.formatIconActive]}>
                      <Ionicons
                        name={option.icon}
                        size={18}
                        color={selected ? COLORS.paper : COLORS.inkDark}
                      />
                    </View>
                    <View style={styles.formatTextWrap}>
                      <Text style={styles.formatTitle}>{option.title}</Text>
                      <Text style={styles.formatSub}>{option.subtitle}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={20}
                      color={selected ? COLORS.routeTerracotta : COLORS.border}
                    />
                  </Pressable>
                );
              })}
            </View>

            {feedback ? (
              <View style={styles.feedbackBanner}>
                <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.routeTerracotta} />
                <Text style={styles.feedbackText}>{feedback}</Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Acciones */}
          <View style={styles.actions}>
            <Pressable
              style={[styles.actionBtn, styles.secondaryBtn, busyAction !== null && styles.disabled]}
              onPress={() => void handleAction('share')}
              disabled={busyAction !== null}
              accessibilityRole="button"
              accessibilityLabel="Enviar por Internet"
            >
              {busyAction === 'share' ? (
                <ActivityIndicator size="small" color={COLORS.ink} />
              ) : (
                <Ionicons name="share-outline" size={18} color={COLORS.ink} />
              )}
              <Text style={styles.secondaryBtnText}>
                {busyAction === 'share' ? 'Generando…' : 'Enviar por Internet'}
              </Text>
            </Pressable>

            <Pressable
              style={[styles.actionBtn, styles.primaryBtn, busyAction !== null && styles.disabled]}
              onPress={() => void handleAction('save')}
              disabled={busyAction !== null}
              accessibilityRole="button"
              accessibilityLabel="Guardar en Fotos para Imprimir"
            >
              {busyAction === 'save' ? (
                <ActivityIndicator size="small" color={COLORS.paper} />
              ) : (
                <Ionicons name="download-outline" size={18} color={COLORS.paper} />
              )}
              <Text style={styles.primaryBtnText}>
                {busyAction === 'save' ? 'Renderizando HD…' : 'Guardar en Fotos para Imprimir'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Lienzos off-screen a resolución completa (3×), montados solo durante la captura. */}
        {offscreenMounted ? (
          <View pointerEvents="none" style={styles.offscreen}>
            {format === 'stamp' ? <StampOnlyExport ref={stampRef} stamp={stamp} background={stampBg} /> : null}
            {format === 'social' ? <SocialPostcardExport ref={socialRef} stamp={stamp} /> : null}
            {format === 'print' ? (
              <PrintReadyPostcardExport stamp={stamp} frontRef={printFrontRef} backRef={printBackRef} />
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20,19,18,0.58)',
  },
  sheet: {
    backgroundColor: COLORS.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.inkDark,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.paperPostcard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 12,
  },
  previewStage: {
    backgroundColor: COLORS.paperPassport,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
  },
  previewBox: {
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperExport,
  },
  previewBoxActive: {
    borderColor: COLORS.routeTerracotta,
    borderWidth: 2,
  },
  scaledInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  printPreviewRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  printPreviewCol: {
    alignItems: 'center',
    gap: 6,
  },
  printSideLabel: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.inkSecondary,
    letterSpacing: 0.6,
  },
  printSideLabelActive: {
    color: COLORS.routeTerracotta,
    fontWeight: '700',
  },
  printHint: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 15,
  },
  bgPills: {
    flexDirection: 'row',
    gap: 8,
  },
  bgPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.paper,
  },
  bgPillActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  bgPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkDark,
  },
  bgPillTextActive: {
    color: COLORS.paper,
  },
  formatList: {
    gap: 8,
  },
  formatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
  },
  formatCardActive: {
    borderColor: COLORS.routeTerracotta,
    backgroundColor: COLORS.paperPostcard,
  },
  formatIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.paperPassport,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatIconActive: {
    backgroundColor: COLORS.routeTerracotta,
  },
  formatTextWrap: {
    flex: 1,
    gap: 2,
  },
  formatTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.inkDark,
  },
  formatSub: {
    fontSize: 11.5,
    color: COLORS.inkSecondary,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.paperPostcard,
    borderWidth: 1,
    borderColor: COLORS.routeTerracotta,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.inkDark,
    lineHeight: 16,
  },
  actions: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderExport,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 24,
    paddingHorizontal: 18,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.paper,
  },
  secondaryBtnText: {
    color: COLORS.ink,
    fontWeight: '600',
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: COLORS.ink,
  },
  primaryBtnText: {
    color: COLORS.paper,
    fontWeight: '600',
    fontSize: 14,
  },
  disabled: {
    opacity: 0.58,
  },
  offscreen: {
    position: 'absolute',
    left: -10000,
    top: 0,
    opacity: 0,
  },
});
