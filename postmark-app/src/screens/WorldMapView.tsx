import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../theme/tokens';
import type { StampItem } from '../types/stamp';
import { clusterStamps, MIN_CLUSTER_DELTA, type StampCluster } from '../utils/clusterStamps';
import { hasRealCoordinates } from '../utils/coordinateFormatter';
import { formatPostalDate } from '../utils/dateFormatter';

interface Props {
  stamps: StampItem[];
  onOpen: (stamp: StampItem) => void;
  onGoToCamera: () => void;
  pendingGeocodingCount?: number;
}

const PIN = 46;

function StampPin({ stamp, selected, onPress }: { stamp: StampItem; selected: boolean; onPress: () => void }) {
  // Los marcadores se rasterizan: hay que dejar que la imagen cargue y luego congelar la vista.
  const currentKey = `${stamp.thumbnailUri ?? stamp.imageUri}:${selected}`;
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const track = settledKey !== currentKey;

  useEffect(() => {
    const t = setTimeout(() => setSettledKey(currentKey), 600);
    return () => clearTimeout(t);
  }, [currentKey]);

  return (
    <Marker
      coordinate={{ latitude: stamp.location.latitude, longitude: stamp.location.longitude }}
      onPress={onPress}
      tracksViewChanges={track}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <View style={[styles.pin, selected && styles.pinSelected]}>
        <Image
          source={{ uri: stamp.thumbnailUri ?? stamp.imageUri }}
          style={styles.pinImage}
          onLoadEnd={() => setSettledKey(currentKey)}
        />
      </View>
    </Marker>
  );
}

function ClusterPin({ cluster, onPress }: { cluster: StampCluster; onPress: () => void }) {
  const top = cluster.stamps[0];
  const below = cluster.stamps[1];
  const expectedLoads = below ? 2 : 1;
  const [loadState, setLoadState] = useState<{ key: string; count: number }>({ key: '', count: 0 });
  const loadedForKey = loadState.key === cluster.key ? loadState.count : 0;
  const track = loadedForKey < expectedLoads;

  const markLoaded = useCallback(() => {
    setLoadState((prev) =>
      prev.key === cluster.key ? { key: cluster.key, count: prev.count + 1 } : { key: cluster.key, count: 1 },
    );
  }, [cluster.key]);

  useEffect(() => {
    const t = setTimeout(() => setLoadState({ key: cluster.key, count: expectedLoads }), 700);
    return () => clearTimeout(t);
  }, [cluster.key, expectedLoads]);

  return (
    <Marker
      coordinate={{ latitude: cluster.latitude, longitude: cluster.longitude }}
      onPress={onPress}
      tracksViewChanges={track}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <View style={styles.clusterBox}>
        <View style={[styles.pin, styles.stackBack, { transform: [{ rotate: '-9deg' }] }]} />
        <View style={[styles.pin, styles.stackBack, { transform: [{ rotate: '8deg' }] }]}>
          {below ? (
            <Image
              source={{ uri: below.thumbnailUri ?? below.imageUri }}
              style={styles.pinImage}
              onLoadEnd={markLoaded}
            />
          ) : null}
        </View>
        <View style={styles.pin}>
          <Image
            source={{ uri: top.thumbnailUri ?? top.imageUri }}
            style={styles.pinImage}
            onLoadEnd={markLoaded}
          />
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{`x${cluster.stamps.length}`}</Text>
        </View>
      </View>
    </Marker>
  );
}

export function WorldMapView({ stamps, onOpen, onGoToCamera, pendingGeocodingCount = 0 }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const hasInitialFit = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lonDelta, setLonDelta] = useState(0.2);
  const located = useMemo(
    () => stamps.filter((s) => hasRealCoordinates(s.location.latitude, s.location.longitude)),
    [stamps],
  );
  const selected = located.find((s) => s.id === selectedId) ?? null;

  // Centro: última ubicación registrada (la lista viene con la más reciente primero).
  const initialRegion = useMemo<Region | undefined>(() => {
    const last = located[0];
    return last
      ? { latitude: last.location.latitude, longitude: last.location.longitude, latitudeDelta: 0.2, longitudeDelta: 0.2 }
      : undefined;
  }, [located]);

  const clusters = useMemo(() => clusterStamps(located, lonDelta), [located, lonDelta]);

  // Acerca la cámara a los miembros del grupo hasta que se desplieguen.
  const expand = useCallback((cluster: StampCluster) => {
    setSelectedId(null);
    const coords = cluster.stamps.map((s) => ({ latitude: s.location.latitude, longitude: s.location.longitude }));
    const lats = coords.map((c) => c.latitude);
    const lons = coords.map((c) => c.longitude);
    const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lons) - Math.min(...lons));
    if (span < MIN_CLUSTER_DELTA / 4) {
      mapRef.current?.animateToRegion(
        { latitude: cluster.latitude, longitude: cluster.longitude, latitudeDelta: MIN_CLUSTER_DELTA / 2, longitudeDelta: MIN_CLUSTER_DELTA / 2 },
        450,
      );
    } else {
      mapRef.current?.fitToCoordinates(coords, { edgePadding: { top: 160, right: 90, bottom: 260, left: 90 }, animated: true });
    }
  }, []);

  const fitAll = useCallback(() => {
    if (located.length < 2) return;
    mapRef.current?.fitToCoordinates(
      located.map((s) => ({ latitude: s.location.latitude, longitude: s.location.longitude })),
      { edgePadding: { top: 120, right: 60, bottom: 220, left: 60 }, animated: true },
    );
  }, [located]);

  // Encuadra una sola vez al cargar el mapa; después preserva siempre el zoom del usuario.
  const handleMapReady = useCallback(() => {
    if (hasInitialFit.current) return;
    hasInitialFit.current = true;
    fitAll();
  }, [fitAll]);

  return (
    <View style={styles.root}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onMapReady={handleMapReady}
        onPress={() => setSelectedId(null)}
        onRegionChangeComplete={(r) => setLonDelta(r.longitudeDelta)}
        showsUserLocation
        showsCompass={false}
      >
        {clusters.map((cluster) =>
          cluster.stamps.length === 1 ? (
            <StampPin
              key={cluster.key}
              stamp={cluster.stamps[0]}
              selected={cluster.stamps[0].id === selectedId}
              onPress={() => setSelectedId(cluster.stamps[0].id)}
            />
          ) : (
            <ClusterPin key={cluster.key} cluster={cluster} onPress={() => expand(cluster)} />
          ),
        )}
      </MapView>

      {located.length === 0 ? (
        <View style={[styles.banner, { top: top + 12 }]}>
          <Text style={styles.bannerText}>
            {stamps.length === 0 ? 'Aún no tienes recuerdos en el mapa.' : 'Tus sellos no tienen ubicación registrada.'}
          </Text>
          <Pressable onPress={onGoToCamera} hitSlop={8}>
            <Text style={styles.bannerLink}>Tomar una foto</Text>
          </Pressable>
        </View>
      ) : pendingGeocodingCount > 0 ? (
        <View style={[styles.pendingPill, { top: top + 12 }]}>
          <Ionicons name="cloud-offline-outline" size={14} color={COLORS.inkSecondary} />
          <Text style={styles.pendingPillText}>
            {pendingGeocodingCount === 1
              ? '1 sello esperando señal para ubicar'
              : `${pendingGeocodingCount} sellos esperando señal para ubicar`}
          </Text>
        </View>
      ) : null}

      {located.length >= 2 ? (
        <Pressable
          style={[styles.fitButton, { bottom: bottom + (selected ? 190 : 96) }]}
          onPress={fitAll}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Ver todos los recuerdos en el mapa"
        >
          <Ionicons name="scan-outline" size={20} color={COLORS.ink} />
        </Pressable>
      ) : null}

      {selected ? (
        <View style={[styles.sheet, { bottom: bottom + 100 }]}>
          <Image source={{ uri: selected.thumbnailUri ?? selected.imageUri }} style={styles.sheetImage} />
          <View style={styles.sheetInfo}>
            <Text style={styles.sheetCity} numberOfLines={1}>{selected.location.placeName ?? selected.location.city}</Text>
            <Text style={styles.sheetMeta} numberOfLines={1}>{`${selected.location.city}, ${selected.location.country}`}</Text>
            <Text style={styles.sheetMeta}>{formatPostalDate(selected.timestamp)}</Text>
          </View>
          <Pressable style={styles.open} onPress={() => onOpen(selected)} accessibilityLabel="Abrir postal">
            <Ionicons name="albums-outline" size={16} color={COLORS.paper} />
            <Text style={styles.openText}>Abrir</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paperMap },
  pin: {
    width: PIN, height: PIN, padding: 3, backgroundColor: COLORS.paperStamp, borderRadius: 4,
    borderWidth: 1, borderColor: COLORS.border,
  },
  pinSelected: { borderColor: COLORS.crimson, borderWidth: 2 },
  clusterBox: { width: PIN + 14, height: PIN + 14, alignItems: 'center', justifyContent: 'center' },
  stackBack: { position: 'absolute' },
  badge: {
    position: 'absolute', top: 0, right: 0, minWidth: 26, height: 20, borderRadius: 10, paddingHorizontal: 5,
    backgroundColor: COLORS.crimson, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.paper,
  },
  badgeText: { color: COLORS.paper, fontSize: 11, fontWeight: '700' },
  pinImage: { flex: 1, borderRadius: 2 },
  banner: {
    position: 'absolute', alignSelf: 'center', backgroundColor: COLORS.overlayBanner, borderRadius: 16,
    paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', gap: 4,
  },
  bannerText: { fontFamily: FONTS.serif, color: COLORS.inkDark },
  bannerLink: { color: COLORS.crimson, fontWeight: '600' },
  pendingPill: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.overlayBanner, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8,
  },
  pendingPillText: { fontSize: 12, color: COLORS.inkSecondary },
  fitButton: {
    position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.overlayTabBar, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  sheet: {
    position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: COLORS.paper, borderRadius: 16, padding: 12,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  sheetImage: { width: 56, height: 56, borderRadius: 4 },
  sheetInfo: { flex: 1 },
  sheetCity: { fontFamily: FONTS.serif, fontSize: 17, fontWeight: '600', color: COLORS.inkDark },
  sheetMeta: { fontSize: 12, color: COLORS.inkSecondary, marginTop: 1 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.ink, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  openText: { color: COLORS.paper, fontWeight: '600' },
});
