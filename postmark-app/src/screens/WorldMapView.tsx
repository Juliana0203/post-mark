import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteTourCard } from '../components/map/RouteTourCard';
import { formatWeatherTag } from '../services/weatherService';
import { COLORS, FONTS } from '../theme/tokens';
import type { StampItem } from '../types/stamp';
import { clusterStamps, MIN_CLUSTER_DELTA, type StampCluster } from '../utils/clusterStamps';
import { formatPostalDate } from '../utils/dateFormatter';
import {
  buildRouteCoordinates,
  ROUTE_DASH_PATTERN,
  sortStampsChronologically,
  TOUR_STEP_MS,
} from '../utils/routePath';

interface Props {
  stamps: StampItem[];
  onOpen: (stamp: StampItem) => void;
  onGoToCamera: () => void;
  pendingGeocodingCount?: number;
}

const PIN = 46;
const TOUR_CAMERA_DURATION_MS = 950;
const TOUR_CAMERA_ALTITUDE = 2400;
const TOUR_CAMERA_ZOOM = 15;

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
  const [tourIndex, setTourIndex] = useState<number | null>(null);

  // Orden ascendente por fecha de creación para trazar la ruta cronológica y el tour guiado.
  const chronological = useMemo(() => sortStampsChronologically(stamps), [stamps]);
  const routeCoordinates = useMemo(() => buildRouteCoordinates(chronological), [chronological]);

  const activeTourIndex = tourIndex !== null && tourIndex < chronological.length ? tourIndex : null;
  const tourStop = activeTourIndex !== null ? chronological[activeTourIndex] : null;
  const isTouring = tourStop !== null;

  const selected = isTouring ? null : chronological.find((s) => s.id === selectedId) ?? null;
  const highlightedId = tourStop?.id ?? selectedId;

  // Centro inicial: parada más reciente registrada.
  const initialRegion = useMemo<Region | undefined>(() => {
    const last = chronological[chronological.length - 1];
    return last
      ? { latitude: last.location.latitude, longitude: last.location.longitude, latitudeDelta: 0.2, longitudeDelta: 0.2 }
      : undefined;
  }, [chronological]);

  const clusters = useMemo(() => clusterStamps(chronological, lonDelta), [chronological, lonDelta]);

  const stopTour = useCallback(() => {
    setTourIndex(null);
  }, []);

  const fitAll = useCallback(() => {
    if (routeCoordinates.length < 2) return;
    mapRef.current?.fitToCoordinates(routeCoordinates, {
      edgePadding: { top: 120, right: 60, bottom: 220, left: 60 },
      animated: true,
    });
  }, [routeCoordinates]);

  const startTour = useCallback(() => {
    if (chronological.length < 2) return;
    Haptics.selectionAsync().catch(() => undefined);
    setSelectedId(null);
    setTourIndex(0);
  }, [chronological.length]);

  const toggleTour = useCallback(() => {
    if (isTouring) stopTour();
    else startTour();
  }, [isTouring, startTour, stopTour]);

  // Recorre cada parada secuencialmente cada 2.5 s animando la cámara del mapa.
  useEffect(() => {
    if (activeTourIndex === null) return;
    const stop = chronological[activeTourIndex];
    if (!stop) return;

    mapRef.current?.animateCamera(
      {
        center: {
          latitude: stop.location.latitude,
          longitude: stop.location.longitude,
        },
        altitude: TOUR_CAMERA_ALTITUDE,
        zoom: TOUR_CAMERA_ZOOM,
        pitch: 28,
        heading: 0,
      },
      { duration: TOUR_CAMERA_DURATION_MS },
    );

    const isLast = activeTourIndex >= chronological.length - 1;
    const timer = setTimeout(() => {
      if (isLast) {
        setTourIndex(null);
        fitAll();
      } else {
        setTourIndex((prev) => (prev === activeTourIndex ? prev + 1 : prev));
      }
    }, TOUR_STEP_MS);

    return () => clearTimeout(timer);
  }, [activeTourIndex, chronological, fitAll]);

  // Acerca la cámara a los miembros del grupo hasta que se desplieguen.
  const expand = useCallback(
    (cluster: StampCluster) => {
      stopTour();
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
    },
    [stopTour],
  );

  // Encuadra una sola vez al cargar el mapa; después preserva siempre el zoom del usuario.
  const handleMapReady = useCallback(() => {
    if (hasInitialFit.current) return;
    hasInitialFit.current = true;
    fitAll();
  }, [fitAll]);

  const handleMapPress = useCallback(() => {
    if (isTouring) stopTour();
    setSelectedId(null);
  }, [isTouring, stopTour]);

  const handleMapInteraction = useCallback(() => {
    if (isTouring) stopTour();
  }, [isTouring, stopTour]);

  const handleOpenFromTour = useCallback(
    (stamp: StampItem) => {
      stopTour();
      onOpen(stamp);
    },
    [onOpen, stopTour],
  );

  const hasBottomCard = Boolean(selected || tourStop);
  const controlsBottom = bottom + (hasBottomCard ? 204 : 96);

  return (
    <View style={styles.root}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onMapReady={handleMapReady}
        onPress={handleMapPress}
        onLongPress={handleMapInteraction}
        onPanDrag={handleMapInteraction}
        onRegionChangeComplete={(r) => setLonDelta(r.longitudeDelta)}
        showsUserLocation
        showsCompass={false}
      >
        {routeCoordinates.length >= 2 ? (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor={COLORS.routeTerracotta}
            strokeWidth={2.5}
            lineDashPattern={ROUTE_DASH_PATTERN}
            lineCap="round"
            lineJoin="round"
            geodesic
          />
        ) : null}

        {clusters.map((cluster) =>
          cluster.stamps.length === 1 ? (
            <StampPin
              key={cluster.key}
              stamp={cluster.stamps[0]}
              selected={cluster.stamps[0].id === highlightedId}
              onPress={() => {
                stopTour();
                setSelectedId(cluster.stamps[0].id);
              }}
            />
          ) : (
            <ClusterPin key={cluster.key} cluster={cluster} onPress={() => expand(cluster)} />
          ),
        )}
      </MapView>

      {chronological.length === 0 ? (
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

      {chronological.length >= 2 ? (
        <>
          <Pressable
            style={[styles.tourButton, isTouring && styles.tourButtonActive, { bottom: controlsBottom }]}
            onPress={toggleTour}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={isTouring ? 'Detener recorrido de ruta' : 'Recorrer ruta'}
          >
            <Ionicons
              name={isTouring ? 'stop-circle-outline' : 'navigate-outline'}
              size={16}
              color={isTouring ? COLORS.paper : COLORS.routeTerracotta}
            />
            <Text style={[styles.tourButtonText, isTouring && styles.tourButtonTextActive]}>
              {isTouring ? 'Detener ruta' : 'Recorrer ruta'}
            </Text>
          </Pressable>

          <Pressable
            style={[styles.fitButton, { bottom: controlsBottom }]}
            onPress={() => {
              stopTour();
              fitAll();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Ver todos los recuerdos en el mapa"
          >
            <Ionicons name="scan-outline" size={20} color={COLORS.ink} />
          </Pressable>
        </>
      ) : null}

      {tourStop && activeTourIndex !== null ? (
        <RouteTourCard
          stop={tourStop}
          index={activeTourIndex}
          total={chronological.length}
          bottomOffset={bottom + 100}
          onOpen={handleOpenFromTour}
          onStop={stopTour}
        />
      ) : selected ? (
        <View style={[styles.sheet, { bottom: bottom + 100 }]}>
          <Image source={{ uri: selected.thumbnailUri ?? selected.imageUri }} style={styles.sheetImage} />
          <View style={styles.sheetInfo}>
            <Text style={styles.sheetCity} numberOfLines={1}>{selected.location.placeName ?? selected.location.city}</Text>
            <Text style={styles.sheetMeta} numberOfLines={1}>{`${selected.location.city}, ${selected.location.country}`}</Text>
            <Text style={styles.sheetMeta}>{formatPostalDate(selected.timestamp)}</Text>
            {selected.weather ? (
              <Text style={styles.sheetWeather} numberOfLines={1}>{formatWeatherTag(selected.weather)}</Text>
            ) : null}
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
  tourButton: {
    position: 'absolute', left: 16, height: 44, borderRadius: 22, paddingHorizontal: 15,
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.overlayTabBar, borderWidth: 1, borderColor: COLORS.borderExport,
    shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  tourButtonActive: {
    backgroundColor: COLORS.routeTerracotta,
    borderColor: COLORS.routeTerracotta,
  },
  tourButtonText: { fontSize: 13, fontWeight: '600', color: COLORS.inkDark },
  tourButtonTextActive: { color: COLORS.paper },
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
  sheetWeather: { fontFamily: FONTS.mono, fontSize: 11, color: COLORS.inkPostmark, opacity: 0.82, marginTop: 2 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.ink, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  openText: { color: COLORS.paper, fontWeight: '600' },
});
