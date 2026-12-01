import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../theme/tokens';
import type { DraftStamp } from '../../types/stamp';

export const POSTCARD_ASPECT = 1.5;

export function PostcardFront({ stamp, width }: { stamp: DraftStamp; width: number }) {
  const frame = width * 0.035;
  const { location } = stamp;
  const title = location.placeName ?? location.city;
  return (
    <View style={[styles.card, { width, height: width / POSTCARD_ASPECT, padding: frame }]}>
      <View style={styles.photoWrap}>
        <Image source={{ uri: stamp.imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        <View style={[styles.caption, { left: frame, bottom: frame * 0.8 }]}>
          <Text style={[styles.city, { fontSize: width * 0.06 }]} numberOfLines={1}>{title}</Text>
          <Text style={[styles.country, { fontSize: width * 0.032 }]} numberOfLines={1}>{location.country}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white, borderRadius: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 5,
  },
  photoWrap: { flex: 1, overflow: 'hidden', backgroundColor: COLORS.paperMap },
  caption: { position: 'absolute' },
  city: {
    color: COLORS.white, fontFamily: FONTS.serif, fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
  },
  country: {
    color: COLORS.white, fontFamily: FONTS.serif, letterSpacing: 2, textTransform: 'uppercase',
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
  },
});
