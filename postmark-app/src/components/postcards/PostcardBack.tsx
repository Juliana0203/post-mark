import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppFonts } from '../../context/FontsContext';
import type { DeviceTilt } from '../../hooks/useDeviceTilt';
import { formatWeatherTag } from '../../services/weatherService';
import { COLORS, FONTS } from '../../theme/tokens';
import type { DraftStamp } from '../../types/stamp';
import { postalCoordinates } from '../../utils/coordinateFormatter';
import { AnimatedInkStamp } from '../stamps/AnimatedInkStamp';
import { ParallaxStampCard } from '../stamps/ParallaxStampCard';
import { StampCard } from '../stamps/StampCard';
import { AirMailBorder, VintagePostmarkVariant } from '../stamps/VintagePostmarkVariants';
import { POSTCARD_ASPECT } from './PostcardFront';
import { InkAudioWaveform, type AudioCapsuleUpdate } from './InkAudioWaveform';
import { ScratchRevealCard } from './ScratchRevealCard';

interface Props {
  stamp: DraftStamp;
  width: number;
  /** Si se define, el matasellos se estampa con animación cada vez que cambia (0 = oculto). */
  inkPlayKey?: number;
  /** Se llama al terminar de editar la nota (blur o al desmontar con cambios). */
  onNoteCommit?: (note: string) => void;
  /** Se llama al grabar o eliminar la cápsula de voz en el reverso. */
  onAudioChange?: (audio: AudioCapsuleUpdate) => void;
  /** false para la exportación: la nota se muestra sin cursor ni teclado. */
  editable?: boolean;
  /** Muestra el interruptor del modo "Postal Misteriosa" raspable (false en exportación PNG). */
  allowScratch?: boolean;
  /** Permite grabar/editar audio (en exportación PNG es false pero se imprime la onda si existe). */
  allowAudio?: boolean;
  /** Notifica al contenedor cuando la capa raspable está activa para evitar volteos accidentales. */
  onScratchModeChange?: (active: boolean) => void;
  /** Inclinación compartida desde InteractivePostcard para dar profundidad 2.5D a la estampilla. */
  tilt?: DeviceTilt;
}

export function PostcardBack({
  stamp,
  width,
  inkPlayKey,
  onNoteCommit,
  onAudioChange,
  editable = true,
  allowScratch = editable,
  allowAudio = editable,
  onScratchModeChange,
  tilt,
}: Props) {
  const fontsLoaded = useAppFonts();
  const propNote = stamp.note ?? '';
  const [draftNote, setDraftNote] = useState(propNote);
  const [prevPropNote, setPrevPropNote] = useState(propNote);
  if (propNote !== prevPropNote) {
    setPrevPropNote(propNote);
    setDraftNote(propNote);
  }
  const [scratchActive, setScratchActive] = useState(false);
  const [scratchKey, setScratchKey] = useState(0);

  const displayedNote = editable ? draftNote : propNote;

  const latest = useRef({ note: draftNote, saved: propNote, onNoteCommit });
  useEffect(() => {
    latest.current.note = draftNote;
    latest.current.saved = propNote;
    latest.current.onNoteCommit = onNoteCommit;
  }, [draftNote, propNote, onNoteCommit]);
  const commit = () => {
    const c = latest.current;
    if (c.note !== c.saved) {
      c.saved = c.note;
      c.onNoteCommit?.(c.note);
    }
  };
  useEffect(() => (editable ? commit : undefined), [editable]);

  const activateScratch = () => {
    Keyboard.dismiss();
    if (editable) commit();
    Haptics.selectionAsync().catch(() => undefined);
    setScratchActive(true);
    setScratchKey((k) => k + 1);
    onScratchModeChange?.(true);
  };

  const resetScratch = () => {
    Haptics.selectionAsync().catch(() => undefined);
    setScratchKey((k) => k + 1);
  };

  const deactivateScratch = () => {
    Haptics.selectionAsync().catch(() => undefined);
    setScratchActive(false);
    onScratchModeChange?.(false);
  };

  const height = width / POSTCARD_ASPECT;
  const pad = width * 0.04;
  const stampW = width * 0.2;
  const postmarkSize = width * 0.2;
  const { location } = stamp;
  const seed = stamp.id ?? stamp.timestamp;
  const variant = stamp.postmarkStyle ?? 'classic';
  const controlFontSize = Math.max(8.5, Math.min(11, width * 0.025));

  return (
    <View style={[styles.card, { width, height, padding: pad }]}>
      <View style={styles.left}>
        <Text style={[styles.heading, fontsLoaded ? styles.headingFont : null, { fontSize: width * 0.03 }]}>NOTA DE VIAJE</Text>
        <View style={styles.noteStage}>
          <TextInput
            style={[styles.note, fontsLoaded ? styles.noteFont : null, { fontSize: width * 0.052, lineHeight: width * 0.062 }]}
            multiline
            editable={editable && !scratchActive}
            value={displayedNote}
            onChangeText={editable ? setDraftNote : undefined}
            onBlur={editable ? commit : undefined}
            placeholder={editable || scratchActive ? 'Querido(a)…' : ''}
            placeholderTextColor={COLORS.inkPlaceholder}
            maxLength={280}
          />
          {allowScratch && scratchActive ? <ScratchRevealCard key={scratchKey} seed={seed} /> : null}
        </View>
        {allowScratch ? (
          scratchActive ? (
            <View style={styles.scratchRow}>
              <Pressable
                style={styles.scratchPill}
                onPress={resetScratch}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Reiniciar tinta raspable"
              >
                <Ionicons name="refresh-outline" size={controlFontSize + 2} color={COLORS.inkSecondary} />
                <Text style={[styles.scratchText, { fontSize: controlFontSize }]} numberOfLines={1}>
                  Reiniciar
                </Text>
              </Pressable>
              <Pressable
                style={styles.scratchPill}
                onPress={deactivateScratch}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Mostrar mensaje sin capa raspable"
              >
                <Ionicons name="eye-outline" size={controlFontSize + 2} color={COLORS.inkSecondary} />
                <Text style={[styles.scratchText, { fontSize: controlFontSize }]} numberOfLines={1}>
                  Mostrar
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={styles.scratchToggle}
              onPress={activateScratch}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Ocultar mensaje con tinta raspable"
            >
              <Ionicons name="sparkles-outline" size={controlFontSize + 2} color={COLORS.inkSecondary} />
              <Text style={[styles.scratchText, { fontSize: controlFontSize }]} numberOfLines={1}>
                Ocultar mensaje con tinta raspable
              </Text>
            </Pressable>
          )
        ) : null}
        <View style={styles.audioSlot}>
          <InkAudioWaveform
            audioUri={stamp.audioUri}
            durationMs={stamp.audioDurationMs}
            waveformSamples={stamp.waveformSamples}
            editable={allowAudio}
            postcardWidth={width}
            onAudioChange={onAudioChange}
          />
        </View>
      </View>
      <View style={[styles.divider, { top: pad, bottom: pad }]} />
      <View style={styles.right}>
        <View style={{ alignSelf: 'flex-end', transform: [{ rotate: '1.5deg' }] }}>
          {tilt ? (
            <ParallaxStampCard
              imageUri={stamp.imageUri}
              country={location.country}
              isoCountryCode={location.isoCountryCode}
              width={stampW}
              seed={seed}
              tilt={tilt}
              enableFrameTilt={false}
            />
          ) : (
            <StampCard
              imageUri={stamp.imageUri}
              country={location.country}
              isoCountryCode={location.isoCountryCode}
              width={stampW}
              seed={seed}
            />
          )}
        </View>
        <View style={styles.addressBlock}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.line, { height: width * 0.07 }]}>
              {i === 1 && stamp.weather ? (
                <Text style={[styles.weather, { fontSize: width * 0.025 }]} numberOfLines={1}>
                  {formatWeatherTag(stamp.weather)}
                </Text>
              ) : null}
              {i === 2 ? (
                <Text style={[styles.coords, { fontSize: width * 0.026 }]} numberOfLines={1}>
                  {postalCoordinates(location.latitude, location.longitude)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', right: pad + width * 0.06, top: pad + width * 0.12 }}>
        {(() => {
          const props = {
            cityName: location.city,
            countryName: location.country,
            date: stamp.timestamp,
            coordinatesText: postalCoordinates(location.latitude, location.longitude),
            weather: stamp.weather,
            size: postmarkSize,
            seed,
          };
          return inkPlayKey === undefined ? (
            <VintagePostmarkVariant variant={variant} {...props} />
          ) : (
            <AnimatedInkStamp {...props} variant={variant} playKey={inkPlayKey} />
          );
        })()}
      </View>
      {variant === 'airmail' ? <AirMailBorder width={width} height={height} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.paperPostcard, borderRadius: 4, flexDirection: 'row',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 5,
  },
  left: { flex: 1, paddingRight: 10 },
  heading: { color: COLORS.inkMuted, letterSpacing: 2, marginBottom: 4 },
  headingFont: { fontFamily: FONTS.editorial },
  noteStage: { flex: 1, position: 'relative' },
  noteFont: { fontFamily: FONTS.handwriting },
  note: { flex: 1, color: COLORS.inkNote, fontFamily: FONTS.serif, textAlignVertical: 'top', padding: 0 },
  scratchToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
    alignSelf: 'flex-start',
  },
  scratchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  scratchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
  },
  scratchText: {
    color: COLORS.inkSecondary,
    fontWeight: '600',
    flexShrink: 1,
  },
  audioSlot: {
    marginTop: 5,
  },
  divider: { position: 'absolute', left: '50%', width: 1, backgroundColor: COLORS.border },
  right: { flex: 1, paddingLeft: 10, justifyContent: 'space-between' },
  addressBlock: { gap: 4 },
  line: { borderBottomWidth: 1, borderBottomColor: COLORS.inkMuted, borderStyle: 'dotted', justifyContent: 'flex-end' },
  weather: { color: COLORS.inkPostmark, fontFamily: FONTS.mono, letterSpacing: 1, opacity: 0.8 },
  coords: { color: COLORS.inkSecondary, fontFamily: FONTS.mono, letterSpacing: 1 },
});
