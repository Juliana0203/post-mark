import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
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

interface Props {
  stamp: DraftStamp;
  width: number;
  /** Si se define, el matasellos se estampa con animación cada vez que cambia (0 = oculto). */
  inkPlayKey?: number;
  /** Se llama al terminar de editar la nota (blur o al desmontar con cambios). */
  onNoteCommit?: (note: string) => void;
  /** false para la exportación: la nota se muestra sin cursor ni teclado. */
  editable?: boolean;
  /** Inclinación compartida desde InteractivePostcard para dar profundidad 2.5D a la estampilla. */
  tilt?: DeviceTilt;
}

export function PostcardBack({ stamp, width, inkPlayKey, onNoteCommit, editable = true, tilt }: Props) {
  const fontsLoaded = useAppFonts();
  const propNote = stamp.note ?? '';
  const [draftNote, setDraftNote] = useState(propNote);
  const [prevPropNote, setPrevPropNote] = useState(propNote);
  if (propNote !== prevPropNote) {
    setPrevPropNote(propNote);
    setDraftNote(propNote);
  }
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
  const height = width / POSTCARD_ASPECT;
  const pad = width * 0.04;
  const stampW = width * 0.2;
  const postmarkSize = width * 0.2;
  const { location } = stamp;
  const seed = stamp.id ?? stamp.timestamp;
  const variant = stamp.postmarkStyle ?? 'classic';

  return (
    <View style={[styles.card, { width, height, padding: pad }]}>
      <View style={styles.left}>
        <Text style={[styles.heading, fontsLoaded ? styles.headingFont : null, { fontSize: width * 0.03 }]}>NOTA DE VIAJE</Text>
        <TextInput
          style={[styles.note, fontsLoaded ? styles.noteFont : null, { fontSize: width * 0.052, lineHeight: width * 0.062 }]}
          multiline
          editable={editable}
          value={displayedNote}
          onChangeText={editable ? setDraftNote : undefined}
          onBlur={editable ? commit : undefined}
          placeholder={editable ? 'Querido(a)…' : ''}
          placeholderTextColor={COLORS.inkPlaceholder}
          maxLength={280}
        />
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
  noteFont: { fontFamily: FONTS.handwriting },
  note: { flex: 1, color: COLORS.inkNote, fontFamily: FONTS.serif, textAlignVertical: 'top', padding: 0 },
  divider: { position: 'absolute', left: '50%', width: 1, backgroundColor: COLORS.border },
  right: { flex: 1, paddingLeft: 10, justifyContent: 'space-between' },
  addressBlock: { gap: 4 },
  line: { borderBottomWidth: 1, borderBottomColor: COLORS.inkMuted, borderStyle: 'dotted', justifyContent: 'flex-end' },
  weather: { color: COLORS.inkPostmark, fontFamily: FONTS.mono, letterSpacing: 1, opacity: 0.8 },
  coords: { color: COLORS.inkSecondary, fontFamily: FONTS.mono, letterSpacing: 1 },
});
