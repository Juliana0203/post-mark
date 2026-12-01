import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StampCard, STAMP_ASPECT } from '../components/stamps/StampCard';
import { StickerDropView } from '../components/stamps/StickerDropView';
import { UNKNOWN_LOCATION } from '../constants/location';
import { COLORS, FONTS } from '../theme/tokens';
import type { StampItem } from '../types/stamp';
import { formatPostalDate } from '../utils/dateFormatter';

interface Props {
  stamps: StampItem[];
  onOpen: (stamp: StampItem) => void;
  onDelete: (stamp: StampItem) => void;
  onGoToCamera: () => void;
  /** Estampilla recién coleccionada: cae sobre su celda con animación. */
  highlightId?: string | null;
  /** Sellos guardados sin señal que esperan geocodificación inversa. */
  pendingGeocodingCount?: number;
}

interface Section {
  title: string;
  count: number;
  data: StampItem[][];
}

interface RowProps {
  row: StampItem[];
  cellWidth: number;
  stampWidth: number;
  highlightId?: string | null;
  onOpen: (stamp: StampItem) => void;
  onDeleteRequest: (stamp: StampItem) => void;
}

const COLUMNS = 2;
const PAD = 20;
const GAP = 18;

const PassportRow = memo(function PassportRow({
  row,
  cellWidth,
  stampWidth,
  highlightId,
  onOpen,
  onDeleteRequest,
}: RowProps) {
  return (
    <View style={styles.row}>
      {row.map((stamp) => (
        <Animated.View key={stamp.id} entering={FadeInDown.duration(260)} style={{ width: cellWidth, alignItems: 'center' }}>
          <Pressable
            onPress={() => onOpen(stamp)}
            onLongPress={() => onDeleteRequest(stamp)}
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
            accessibilityLabel={`Abrir postal de ${stamp.location.city}`}
          >
            <View style={{ height: stampWidth * STAMP_ASPECT, width: stampWidth, transform: [{ rotate: `${(stamp.id.charCodeAt(0) % 5) - 2}deg` }] }}>
              <StickerDropView play={stamp.id === highlightId}>
                <StampCard
                  imageUri={stamp.thumbnailUri ?? stamp.imageUri}
                  country={stamp.location.country}
                  isoCountryCode={stamp.location.isoCountryCode}
                  width={stampWidth}
                  seed={stamp.id}
                />
              </StickerDropView>
              {stamp.isFavorite ? (
                <View pointerEvents="none" style={styles.favBadge}>
                  <Ionicons name="heart" size={11} color={COLORS.crimson} />
                </View>
              ) : null}
            </View>
          </Pressable>
          <Text style={styles.city} numberOfLines={1}>{stamp.location.city}</Text>
          <Text style={styles.date}>{formatPostalDate(stamp.timestamp)}</Text>
        </Animated.View>
      ))}
    </View>
  );
});

function buildSections(stamps: StampItem[]): Section[] {
  const groups = new Map<string, StampItem[]>();
  for (const s of stamps) {
    const country = s.location.country?.trim() || UNKNOWN_LOCATION;
    groups.set(country, [...(groups.get(country) ?? []), s]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === UNKNOWN_LOCATION ? 1 : b === UNKNOWN_LOCATION ? -1 : a.localeCompare(b, 'es')))
    .map(([title, items]) => {
      const rows: StampItem[][] = [];
      for (let i = 0; i < items.length; i += COLUMNS) rows.push(items.slice(i, i + COLUMNS));
      return { title, count: items.length, data: rows };
    });
}

export function PassportView({
  stamps,
  onOpen,
  onDelete,
  onGoToCamera,
  highlightId,
  pendingGeocodingCount = 0,
}: Props) {
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const favoriteCount = useMemo(() => stamps.reduce((acc, s) => (s.isFavorite ? acc + 1 : acc), 0), [stamps]);
  const showingFavorites = onlyFavorites && favoriteCount > 0;
  const visibleStamps = useMemo(
    () => (showingFavorites ? stamps.filter((s) => s.isFavorite) : stamps),
    [showingFavorites, stamps],
  );
  const sections = useMemo(() => buildSections(visibleStamps), [visibleStamps]);
  const cellWidth = (width - PAD * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const stampWidth = cellWidth * 0.86;

  const confirmDelete = useCallback(
    (stamp: StampItem) =>
      Alert.alert('Eliminar estampilla', `¿Quitar el sello de ${stamp.location.city} de tu pasaporte?`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => onDelete(stamp) },
      ]),
    [onDelete],
  );

  const renderRow = useCallback(
    ({ item: row }: { item: StampItem[] }) => (
      <PassportRow
        row={row}
        cellWidth={cellWidth}
        stampWidth={stampWidth}
        highlightId={highlightId}
        onOpen={onOpen}
        onDeleteRequest={confirmDelete}
      />
    ),
    [cellWidth, stampWidth, highlightId, onOpen, confirmDelete],
  );

  if (stamps.length === 0) {
    return (
      <View style={[styles.root, styles.empty, { paddingTop: top }]}>
        <Ionicons name="book-outline" size={56} color={COLORS.inkMuted} />
        <Text style={styles.emptyTitle}>Tu pasaporte está vacío</Text>
        <Text style={styles.emptyBody}>Sal a explorar y toma tu primera foto para coleccionar tu primer sello.</Text>
        <Pressable style={styles.cta} onPress={onGoToCamera}>
          <Ionicons name="camera" size={18} color={COLORS.paper} />
          <Text style={styles.ctaText}>Tomar primera foto</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <SectionList
        sections={sections}
        keyExtractor={(row) => row[0].id}
        stickySectionHeadersEnabled={false}
        removeClippedSubviews
        contentContainerStyle={{ paddingTop: top + 16, paddingBottom: bottom + 120, paddingHorizontal: PAD }}
        ListHeaderComponent={
          <View style={styles.title}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.titleText}>Pasaporte</Text>
                <Text style={styles.titleSub}>{`${stamps.length} ${stamps.length === 1 ? 'sello' : 'sellos'}`}</Text>
              </View>
              {favoriteCount > 0 ? (
                <Pressable
                  style={[styles.favFilter, showingFavorites && styles.favFilterActive]}
                  onPress={() => setOnlyFavorites((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: showingFavorites }}
                >
                  <Ionicons
                    name={showingFavorites ? 'heart' : 'heart-outline'}
                    size={14}
                    color={showingFavorites ? COLORS.paper : COLORS.crimson}
                  />
                  <Text style={[styles.favFilterText, showingFavorites && styles.favFilterTextActive]}>
                    {`Favoritos (${favoriteCount})`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {pendingGeocodingCount > 0 ? (
              <View style={styles.pendingBanner}>
                <Ionicons name="cloud-offline-outline" size={14} color={COLORS.inkSecondary} />
                <Text style={styles.pendingText}>
                  {pendingGeocodingCount === 1
                    ? '1 sello esperando conexión para ubicar'
                    : `${pendingGeocodingCount} sellos esperando conexión para ubicar`}
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title.toUpperCase()}</Text>
            <Text style={styles.sectionCount}>{String(section.count)}</Text>
          </View>
        )}
        renderItem={renderRow}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paperPassport },
  title: { marginBottom: 8, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  titleText: { fontFamily: FONTS.serif, fontSize: 34, fontWeight: '700', color: COLORS.inkDark },
  titleSub: { fontFamily: FONTS.serif, fontSize: 14, color: COLORS.inkMuted, marginTop: 2 },
  favFilter: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.paper,
  },
  favFilterActive: { backgroundColor: COLORS.crimson, borderColor: COLORS.crimson },
  favFilterText: { fontSize: 12, fontWeight: '600', color: COLORS.inkDark },
  favFilterTextActive: { color: COLORS.paper },
  pendingBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    backgroundColor: COLORS.paperStamp, borderWidth: 1, borderColor: COLORS.borderExport,
  },
  pendingText: { fontSize: 12, color: COLORS.inkSecondary },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 6, marginTop: 24, marginBottom: 16,
  },
  sectionTitle: { fontFamily: FONTS.serif, fontSize: 15, letterSpacing: 3, color: COLORS.inkDark, fontWeight: '600' },
  sectionCount: { fontFamily: FONTS.serif, fontSize: 14, color: COLORS.inkMuted },
  row: { flexDirection: 'row', gap: GAP, marginBottom: 22 },
  favBadge: {
    position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11,
    backgroundColor: COLORS.overlayToast, alignItems: 'center', justifyContent: 'center',
  },
  city: { marginTop: 10, fontFamily: FONTS.serif, fontSize: 14, color: COLORS.inkDark, fontWeight: '600', maxWidth: '90%' },
  date: { marginTop: 2, fontSize: 11, letterSpacing: 1, color: COLORS.inkMuted },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 24, color: COLORS.inkDark, fontWeight: '600' },
  emptyBody: { fontFamily: FONTS.serif, fontSize: 15, color: COLORS.inkSecondary, textAlign: 'center', lineHeight: 22 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.ink, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 28, marginTop: 12 },
  ctaText: { color: COLORS.paper, fontWeight: '600' },
});
