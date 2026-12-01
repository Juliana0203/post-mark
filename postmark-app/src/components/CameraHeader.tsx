import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../theme/tokens';

export type LocationPermissionStatus = 'pending' | 'granted' | 'denied';

interface Props {
  city: string | null;
  country: string | null;
  stampCount: number;
  locationStatus?: LocationPermissionStatus;
  onPressLocation?: () => void;
}

export function CameraHeader({
  city,
  country,
  stampCount,
  locationStatus = 'pending',
  onPressLocation,
}: Props) {
  const { top } = useSafeAreaInsets();
  const isDenied = locationStatus === 'denied';
  const label = isDenied
    ? 'Sin ubicación'
    : city
      ? [city, country].filter(Boolean).join(' · ')
      : 'Localizando…';

  return (
    <View style={[styles.bar, { paddingTop: top + 8 }]}>
      <Pressable
        style={styles.location}
        onPress={onPressLocation}
        disabled={!onPressLocation}
        hitSlop={8}
        accessibilityRole={onPressLocation ? 'button' : 'text'}
        accessibilityLabel={isDenied ? 'Ubicación desactivada, abrir ajustes' : label}
      >
        <Ionicons
          name={isDenied ? 'location-outline' : 'compass-outline'}
          size={18}
          color={isDenied ? COLORS.paperHintOnDark : COLORS.paper}
        />
        <Text style={[styles.locationText, isDenied && styles.locationDenied]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      <View style={styles.counter}>
        <Ionicons name="mail-outline" size={16} color={COLORS.ink} />
        <Text style={styles.counterText}>{stampCount}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.overlayBar,
  },
  location: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  locationText: { color: COLORS.paper, fontSize: 15, fontFamily: FONTS.serif, flexShrink: 1 },
  locationDenied: { color: COLORS.paperHintOnDark },
  counter: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.paper, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 12,
  },
  counterText: { color: COLORS.ink, fontWeight: '600' },
});
