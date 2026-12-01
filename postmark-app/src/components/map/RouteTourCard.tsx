import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { formatWeatherTag } from '../../services/weatherService';
import { COLORS, FONTS } from '../../theme/tokens';
import type { StampItem } from '../../types/stamp';
import { formatPostalDate } from '../../utils/dateFormatter';

interface Props {
  stop: StampItem;
  index: number;
  total: number;
  bottomOffset: number;
  onOpen: (stamp: StampItem) => void;
  onStop: () => void;
}

/** Tarjeta inferior que acompaña cada parada del modo "Recorrer ruta" en el mapa. */
export function RouteTourCard({ stop, index, total, bottomOffset, onOpen, onStop }: Props) {
  const placeTitle = stop.location.placeName ?? stop.location.city;
  const progressPct = total > 0 ? Math.min(100, ((index + 1) / total) * 100) : 0;

  return (
    <Animated.View
      entering={FadeInDown.duration(240)}
      exiting={FadeOutDown.duration(180)}
      style={[styles.card, { bottom: bottomOffset }]}
    >
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>

      <View style={styles.row}>
        <Image source={{ uri: stop.thumbnailUri ?? stop.imageUri }} style={styles.thumb} />
        <View style={styles.info}>
          <Text style={styles.step}>{`PARADA ${index + 1} DE ${total}`}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {placeTitle}
          </Text>
          <Text style={styles.date} numberOfLines={1}>
            {formatPostalDate(stop.timestamp)}
          </Text>
          {stop.weather ? (
            <Text style={styles.weather} numberOfLines={1}>
              {formatWeatherTag(stop.weather)}
            </Text>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={styles.openButton}
            onPress={() => onOpen(stop)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Abrir postal de esta parada"
          >
            <Ionicons name="albums-outline" size={16} color={COLORS.paper} />
          </Pressable>
          <Pressable
            style={styles.closeButton}
            onPress={onStop}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Detener recorrido"
          >
            <Ionicons name="close" size={16} color={COLORS.inkSecondary} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: COLORS.paper,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 7,
  },
  progressTrack: {
    height: 3,
    backgroundColor: COLORS.paperMap,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.routeTerracotta,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  thumb: {
    width: 58,
    height: 58,
    borderRadius: 6,
    backgroundColor: COLORS.paperPassport,
  },
  info: {
    flex: 1,
    gap: 1,
  },
  step: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1.2,
    color: COLORS.routeTerracotta,
    fontWeight: '700',
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.inkDark,
  },
  date: {
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  weather: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    letterSpacing: 0.8,
    color: COLORS.inkPostmark,
    opacity: 0.82,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  openButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.paperPostcard,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
