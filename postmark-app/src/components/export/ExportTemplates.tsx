import { forwardRef, useMemo, type RefObject } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useAppFonts } from '../../context/FontsContext';
import { formatAudioDuration } from '../../services/audioCapsuleService';
import { formatWeatherTag } from '../../services/weatherService';
import { COLORS, FONTS } from '../../theme/tokens';
import type { DraftStamp } from '../../types/stamp';
import { hasRealCoordinates, postalCoordinates } from '../../utils/coordinateFormatter';
import { formatPostalDate } from '../../utils/dateFormatter';
import {
  buildArchivalMatrix,
  PRINT_BLEED_PT,
  PRINT_EXPORT_SIZE,
  SOCIAL_EXPORT_SIZE,
  STAMP_EXPORT_SIZE,
  type StampExportBackground,
} from '../../utils/exportSpecs';
import { hashString, seededRandom } from '../../utils/seededRandom';
import { InkAudioWaveform } from '../postcards/InkAudioWaveform';
import { PostcardBack } from '../postcards/PostcardBack';
import { PostcardFront } from '../postcards/PostcardFront';
import { StampCard } from '../stamps/StampCard';
import { AirMailBorder, VintagePostmarkVariant } from '../stamps/VintagePostmarkVariants';

export interface StampOnlyExportProps {
  stamp: DraftStamp;
  background?: StampExportBackground;
}

/**
 * Plantilla A — Estampilla Individual (320×400 pt -> 960×1200 px a 3×).
 * Ideal como sticker PNG con canal alfa o para imprimir sobre papel adhesivo crema.
 */
export const StampOnlyExport = forwardRef<View, StampOnlyExportProps>(function StampOnlyExport(
  { stamp, background = 'transparent' },
  ref,
) {
  const { location } = stamp;
  const seed = stamp.id ?? stamp.timestamp;
  const isTransparent = background === 'transparent';

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[
        styles.stampCanvas,
        {
          width: STAMP_EXPORT_SIZE.width,
          height: STAMP_EXPORT_SIZE.height,
          backgroundColor: isTransparent ? 'transparent' : COLORS.paperExport,
        },
      ]}
    >
      <View style={styles.stampShadowWrap}>
        <StampCard
          imageUri={stamp.imageUri}
          country={location.country}
          isoCountryCode={location.isoCountryCode}
          width={244}
          seed={seed}
        />
      </View>
    </View>
  );
});

export interface SocialPostcardExportProps {
  stamp: DraftStamp;
}

/**
 * Plantilla B — Postal Digital Social (360×640 pt -> 1080×1920 px exactos a 3×).
 * Muestra anverso arriba y reverso abajo sobre papel texturizado con marca de agua discreta.
 */
export const SocialPostcardExport = forwardRef<View, SocialPostcardExportProps>(function SocialPostcardExport(
  { stamp },
  ref,
) {
  const fontsLoaded = useAppFonts();
  const { location } = stamp;
  const seed = stamp.id ?? stamp.timestamp;
  const title = location.placeName ?? location.city;
  const W = SOCIAL_EXPORT_SIZE.width;
  const H = SOCIAL_EXPORT_SIZE.height;
  const cardWidth = 312;

  const grainDots = useMemo(() => {
    const rnd = seededRandom(hashString(`social-grain:${seed}`));
    return Array.from({ length: 140 }, () => ({
      cx: rnd() * W,
      cy: rnd() * H,
      r: 0.5 + rnd() * 1.1,
      opacity: 0.05 + rnd() * 0.08,
    }));
  }, [H, W, seed]);

  return (
    <View ref={ref} collapsable={false} style={[styles.socialCanvas, { width: W, height: H }]}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={W} height={H} fill={COLORS.paperExport} />
        {grainDots.map((dot, idx) => (
          <Circle key={idx} cx={dot.cx} cy={dot.cy} r={dot.r} fill={COLORS.inkSecondary} opacity={dot.opacity} />
        ))}
        <Rect
          x={14}
          y={14}
          width={W - 28}
          height={H - 28}
          rx={6}
          fill="none"
          stroke={COLORS.borderExport}
          strokeWidth={1}
        />
      </Svg>

      <View style={styles.socialHeader}>
        <Text style={[styles.socialTitle, fontsLoaded ? styles.editorialFont : null]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.socialMeta} numberOfLines={1}>
          {`${location.country.toUpperCase()} · ${formatPostalDate(stamp.timestamp)}`}
        </Text>
        {stamp.weather ? (
          <Text style={styles.socialWeather} numberOfLines={1}>
            {formatWeatherTag(stamp.weather)}
          </Text>
        ) : null}
      </View>

      <View style={styles.socialCards}>
        <PostcardFront stamp={stamp} width={cardWidth} />
        <PostcardBack
          stamp={stamp}
          width={cardWidth}
          editable={false}
          allowScratch={false}
          allowAudio={false}
        />
      </View>

      <View style={styles.socialFooter}>
        <View style={styles.socialRule} />
        <Text style={[styles.watermark, fontsLoaded ? styles.editorialFont : null]}>POSTMARK</Text>
        <View style={styles.socialRule} />
      </View>
    </View>
  );
});

/** Marcas sutiles de sangrado (bleed) en las 4 esquinas para corte de imprenta 6×4". */
function PrintCropMarks({ width, height, bleed, color }: { width: number; height: number; bleed: number; color: string }) {
  const len = 7;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Superior izquierda */}
      <Line x1={bleed} y1={2} x2={bleed} y2={2 + len} stroke={color} strokeWidth={0.75} opacity={0.45} />
      <Line x1={2} y1={bleed} x2={2 + len} y2={bleed} stroke={color} strokeWidth={0.75} opacity={0.45} />
      {/* Superior derecha */}
      <Line x1={width - bleed} y1={2} x2={width - bleed} y2={2 + len} stroke={color} strokeWidth={0.75} opacity={0.45} />
      <Line x1={width - 2 - len} y1={bleed} x2={width - 2} y2={bleed} stroke={color} strokeWidth={0.75} opacity={0.45} />
      {/* Inferior izquierda */}
      <Line x1={bleed} y1={height - 2 - len} x2={bleed} y2={height - 2} stroke={color} strokeWidth={0.75} opacity={0.45} />
      <Line x1={2} y1={height - bleed} x2={2 + len} y2={height - bleed} stroke={color} strokeWidth={0.75} opacity={0.45} />
      {/* Inferior derecha */}
      <Line x1={width - bleed} y1={height - 2 - len} x2={width - bleed} y2={height - 2} stroke={color} strokeWidth={0.75} opacity={0.45} />
      <Line x1={width - 2 - len} y1={height - bleed} x2={width - 2} y2={height - bleed} stroke={color} strokeWidth={0.75} opacity={0.45} />
    </Svg>
  );
}

export interface PrintReadySideProps {
  stamp: DraftStamp;
}

/**
 * Plantilla C — Cara 1 (Anverso 6×4" / 15×10 cm -> 1800×1200 px a 300 DPI).
 * Fotografía a sangre completa (bleed) con título tipográfico dentro del área segura.
 */
export const PrintReadyFrontExport = forwardRef<View, PrintReadySideProps>(function PrintReadyFrontExport(
  { stamp },
  ref,
) {
  const { location } = stamp;
  const title = location.placeName ?? location.city;
  const W = PRINT_EXPORT_SIZE.width;
  const H = PRINT_EXPORT_SIZE.height;
  const safeInset = PRINT_BLEED_PT + 18;

  return (
    <View ref={ref} collapsable={false} style={[styles.printFrontCanvas, { width: W, height: H }]}>
      <Image source={{ uri: stamp.imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={styles.printFrontScrim} />
      <View style={[styles.printFrontCaption, { left: safeInset, right: safeInset, bottom: safeInset }]}>
        <Text style={styles.printFrontTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.printFrontCountry} numberOfLines={1}>
          {`${location.country} · ${formatPostalDate(stamp.timestamp)}`}
        </Text>
      </View>
      <PrintCropMarks width={W} height={H} bleed={PRINT_BLEED_PT} color="#FFFFFF" />
    </View>
  );
});

/**
 * Plantilla C — Cara 2 (Reverso 6×4" / 15×10 cm -> 1800×1200 px a 300 DPI).
 * Incluye nota manuscrita, onda sonora, estampilla, matasellos, líneas postales y matriz QR/coordenadas exactas.
 */
export const PrintReadyBackExport = forwardRef<View, PrintReadySideProps>(function PrintReadyBackExport(
  { stamp },
  ref,
) {
  const fontsLoaded = useAppFonts();
  const { location } = stamp;
  const W = PRINT_EXPORT_SIZE.width;
  const H = PRINT_EXPORT_SIZE.height;
  const safePad = PRINT_BLEED_PT + 20;
  const seed = stamp.id ?? stamp.timestamp;
  const variant = stamp.postmarkStyle ?? 'classic';
  const hasCoords = hasRealCoordinates(location.latitude, location.longitude);
  const exactCoords = hasCoords
    ? `${location.latitude.toFixed(4)}°, ${location.longitude.toFixed(4)}°`
    : 'SIN COORDENADAS GPS';
  const hasArchiveData = hasCoords || Boolean(stamp.audioUri);
  const matrix = useMemo(() => buildArchivalMatrix(`${seed}|${exactCoords}|${stamp.audioUri ?? ''}`, 11), [exactCoords, seed, stamp.audioUri]);
  const qrSize = 44;
  const cellSize = qrSize / matrix.length;

  return (
    <View ref={ref} collapsable={false} style={[styles.printBackCanvas, { width: W, height: H, padding: safePad }]}>
      <View style={styles.printBackLeft}>
        <Text style={[styles.printHeading, fontsLoaded ? styles.editorialFont : null]}>NOTA DE VIAJE</Text>
        <Text
          style={[styles.printNote, fontsLoaded ? styles.handwritingFont : null]}
          numberOfLines={7}
        >
          {stamp.note?.trim() ? stamp.note : ' '}
        </Text>

        {stamp.audioUri ? (
          <View style={styles.printAudioWrap}>
            <InkAudioWaveform
              audioUri={stamp.audioUri}
              durationMs={stamp.audioDurationMs}
              waveformSamples={stamp.waveformSamples}
              editable={false}
              postcardWidth={W - safePad * 2}
            />
          </View>
        ) : null}

        {hasArchiveData ? (
          <View style={styles.archiveStampRow}>
            <View style={styles.qrFrame}>
              <Svg width={qrSize} height={qrSize} viewBox={`0 0 ${qrSize} ${qrSize}`}>
                {matrix.map((row, r) =>
                  row.map((filled, c) =>
                    filled ? (
                      <Rect
                        key={`${r}-${c}`}
                        x={c * cellSize}
                        y={r * cellSize}
                        width={cellSize + 0.15}
                        height={cellSize + 0.15}
                        fill={COLORS.inkPostmark}
                      />
                    ) : null,
                  ),
                )}
              </Svg>
            </View>
            <View style={styles.archiveTextCol}>
              <Text style={styles.archiveBrand}>ARCHIVO POSTMARK</Text>
              <Text style={styles.archiveDetail} numberOfLines={1}>
                {exactCoords}
              </Text>
              {stamp.audioUri ? (
                <Text style={styles.archiveDetail} numberOfLines={1}>
                  {`CÁPSULA DE VOZ · ${formatAudioDuration(stamp.audioDurationMs ?? 0)}`}
                </Text>
              ) : (
                <Text style={styles.archiveDetail} numberOfLines={1}>
                  {formatPostalDate(stamp.timestamp)}
                </Text>
              )}
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.printDivider, { top: safePad, bottom: safePad }]} />

      <View style={styles.printBackRight}>
        <View style={styles.printStampWrap}>
          <StampCard
            imageUri={stamp.imageUri}
            country={location.country}
            isoCountryCode={location.isoCountryCode}
            width={112}
            seed={seed}
          />
        </View>

        <View style={styles.printAddressBlock}>
          {[0, 1, 2, 3].map((idx) => (
            <View key={idx} style={styles.printAddressLine}>
              {idx === 2 && stamp.weather ? (
                <Text style={styles.printWeatherText} numberOfLines={1}>
                  {formatWeatherTag(stamp.weather)}
                </Text>
              ) : null}
              {idx === 3 ? (
                <Text style={styles.printCoordsText} numberOfLines={1}>
                  {postalCoordinates(location.latitude, location.longitude)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      <View pointerEvents="none" style={[styles.printPostmarkPos, { right: safePad + 36, top: safePad + 54 }]}>
        <VintagePostmarkVariant
          variant={variant}
          cityName={location.city}
          countryName={location.country}
          date={stamp.timestamp}
          coordinatesText={postalCoordinates(location.latitude, location.longitude)}
          weather={stamp.weather}
          size={112}
          seed={seed}
        />
      </View>

      {variant === 'airmail' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: PRINT_BLEED_PT }]}>
          <AirMailBorder width={W - PRINT_BLEED_PT * 2} height={H - PRINT_BLEED_PT * 2} />
        </View>
      ) : null}
      <PrintCropMarks width={W} height={H} bleed={PRINT_BLEED_PT} color={COLORS.inkSecondary} />
    </View>
  );
});

export interface PrintReadyPostcardExportProps {
  stamp: DraftStamp;
  frontRef: RefObject<View | null>;
  backRef: RefObject<View | null>;
}

/** Contenedor de ambas caras HD (Anverso + Reverso) listas para capturar y guardar a 300 DPI. */
export function PrintReadyPostcardExport({ stamp, frontRef, backRef }: PrintReadyPostcardExportProps) {
  return (
    <View style={styles.printPair}>
      <PrintReadyFrontExport ref={frontRef} stamp={stamp} />
      <PrintReadyBackExport ref={backRef} stamp={stamp} />
    </View>
  );
}

const styles = StyleSheet.create({
  stampCanvas: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampShadowWrap: {
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  socialCanvas: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 30,
    paddingHorizontal: 24,
  },
  socialHeader: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
  },
  socialTitle: {
    fontFamily: FONTS.serif,
    fontSize: 22,
    color: COLORS.inkDark,
    letterSpacing: 0.8,
  },
  socialMeta: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1.8,
    color: COLORS.inkSecondary,
  },
  socialWeather: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1.3,
    color: COLORS.inkPostmark,
    opacity: 0.8,
  },
  socialCards: {
    gap: 18,
    alignItems: 'center',
  },
  socialFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  socialRule: {
    width: 28,
    height: 1,
    backgroundColor: COLORS.border,
  },
  watermark: {
    fontFamily: FONTS.serif,
    fontSize: 11,
    letterSpacing: 4,
    color: COLORS.inkMuted,
  },
  editorialFont: {
    fontFamily: FONTS.editorial,
  },
  handwritingFont: {
    fontFamily: FONTS.handwriting,
  },
  printPair: {
    gap: 16,
  },
  printFrontCanvas: {
    backgroundColor: COLORS.darkStage,
    overflow: 'hidden',
  },
  printFrontScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 130,
    backgroundColor: 'rgba(20,19,18,0.34)',
  },
  printFrontCaption: {
    position: 'absolute',
  },
  printFrontTitle: {
    color: COLORS.white,
    fontFamily: FONTS.serif,
    fontSize: 32,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  printFrontCountry: {
    color: COLORS.paperLightOnDark,
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  printBackCanvas: {
    backgroundColor: COLORS.paperPostcard,
    flexDirection: 'row',
  },
  printBackLeft: {
    flex: 1,
    paddingRight: 18,
  },
  printHeading: {
    fontSize: 12,
    color: COLORS.inkMuted,
    letterSpacing: 2.4,
    marginBottom: 8,
  },
  printNote: {
    flex: 1,
    color: COLORS.inkNote,
    fontFamily: FONTS.serif,
    fontSize: 23,
    lineHeight: 28,
  },
  printAudioWrap: {
    marginTop: 6,
    marginBottom: 8,
  },
  archiveStampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderExport,
  },
  qrFrame: {
    padding: 3,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 3,
  },
  archiveTextCol: {
    flex: 1,
    gap: 2,
  },
  archiveBrand: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.inkPostmark,
  },
  archiveDetail: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: COLORS.inkSecondary,
    letterSpacing: 0.6,
  },
  printDivider: {
    position: 'absolute',
    left: '50%',
    width: 1,
    backgroundColor: COLORS.border,
  },
  printBackRight: {
    flex: 1,
    paddingLeft: 18,
    justifyContent: 'space-between',
  },
  printStampWrap: {
    alignSelf: 'flex-end',
    transform: [{ rotate: '1.5deg' }],
  },
  printAddressBlock: {
    gap: 6,
  },
  printAddressLine: {
    height: 28,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.inkMuted,
    borderStyle: 'dotted',
    justifyContent: 'flex-end',
  },
  printWeatherText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    letterSpacing: 1,
    color: COLORS.inkPostmark,
    opacity: 0.82,
  },
  printCoordsText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    letterSpacing: 1.2,
    color: COLORS.inkSecondary,
  },
  printPostmarkPos: {
    position: 'absolute',
  },
});
