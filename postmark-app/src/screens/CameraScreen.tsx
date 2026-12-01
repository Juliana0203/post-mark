import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraHeader, type LocationPermissionStatus } from '../components/CameraHeader';
import { CaptureButton } from '../components/CaptureButton';
import { StampPreviewModal } from '../components/StampPreviewModal';
import { EMPTY_LOCATION } from '../constants/location';
import { useStamps } from '../context/StampsContext';
import { getCurrentStampLocation, requestLocationPermission, reverseGeocode } from '../services/locationService';
import { playShutterClick, preloadSounds } from '../services/soundService';
import { fetchCurrentWeather } from '../services/weatherService';
import { COLORS, FONTS } from '../theme/tokens';
import type { PendingCapture, StampItem } from '../types/stamp';
import { PostcardViewerScreen } from './PostcardViewerScreen';

interface Props {
  /** Se llama tras coleccionar una estampilla (p. ej. para llevar al pasaporte). */
  onCollected?: (stamp: StampItem) => void;
}

export function CameraScreen({ onCollected }: Props) {
  const cameraRef = useRef<CameraView>(null);
  const mountedRef = useRef(true);
  const { stamps } = useStamps();
  const [permission, requestPermission] = useCameraPermissions();
  const [locationStatus, setLocationStatus] = useState<LocationPermissionStatus>('pending');
  const [city, setCity] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [pending, setPending] = useState<PendingCapture | null>(null);
  const locationGranted = locationStatus === 'granted';

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    preloadSounds();
    requestLocationPermission()
      .then((granted) => setLocationStatus(granted ? 'granted' : 'denied'))
      .catch(() => setLocationStatus('denied'));
  }, []);

  // Indicador de ciudad en vivo
  useEffect(() => {
    if (!locationGranted) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, distanceInterval: 100, timeInterval: 15000 },
      async ({ coords }) => {
        const place = await reverseGeocode(coords.latitude, coords.longitude);
        if (cancelled) return;
        setCity(place.city);
        setCountry(place.country);
      },
    )
      .then((sub) => {
        if (cancelled) sub.remove();
        else subscription = sub;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [locationGranted]);

  const promptLocationSettings = useCallback(() => {
    Alert.alert(
      'Ubicación desactivada',
      'Activa el acceso a tu ubicación en Ajustes para certificar el lugar y las coordenadas en cada matasellos.',
      [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Abrir Ajustes', onPress: () => void Linking.openSettings() },
      ],
    );
  }, []);

  const capture = useCallback(async () => {
    if (capturing || !cameraRef.current) return;
    setCapturing(true);
    playShutterClick();
    try {
      const photoPromise = cameraRef.current.takePictureAsync({ quality: 0.85 });
      const locationPromise = locationGranted ? getCurrentStampLocation() : Promise.reject(new Error('sin permiso'));
      const [photo, location] = await Promise.all([photoPromise, locationPromise.catch(() => null)]);
      if (!photo?.uri) throw new Error('Sin imagen');
      let resolvedLocation = EMPTY_LOCATION;
      let needsGeocoding = false;
      if (location) {
        const { needsGeocoding: pendingGeocode, ...place } = location;
        resolvedLocation = place;
        needsGeocoding = pendingGeocode;
      }
      const timestamp = new Date().toISOString();
      setPending({
        imageUri: photo.uri,
        timestamp,
        needsGeocoding,
        location: resolvedLocation,
      });

      // Consulta el clima en segundo plano sin bloquear el revelado ni el guardado offline.
      if (location) {
        void fetchCurrentWeather(resolvedLocation.latitude, resolvedLocation.longitude).then((weather) => {
          if (!weather || !mountedRef.current) return;
          setPending((prev) => (prev && prev.timestamp === timestamp ? { ...prev, weather } : prev));
        });
      }
    } catch {
      Alert.alert('Error', 'No se pudo capturar la foto.');
    } finally {
      setCapturing(false);
    }
  }, [capturing, locationGranted]);

  if (!permission) return <View style={styles.center} />;
  if (!permission.granted) {
    const permanentlyDenied = permission.canAskAgain === false;
    return (
      <View style={styles.center}>
        <Text style={styles.message}>
          {permanentlyDenied
            ? 'El acceso a la cámara está desactivado. Actívalo en Ajustes para crear estampillas.'
            : 'PostMark necesita tu cámara para crear estampillas.'}
        </Text>
        <Pressable
          style={styles.permissionButton}
          onPress={permanentlyDenied ? () => void Linking.openSettings() : requestPermission}
        >
          <Text style={styles.permissionText}>{permanentlyDenied ? 'Abrir Ajustes' : 'Conceder acceso'}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
      <CameraHeader
        city={city}
        country={country}
        stampCount={stamps.length}
        locationStatus={locationStatus}
        onPressLocation={locationStatus === 'denied' ? promptLocationSettings : undefined}
      />
      <View style={styles.shutter}>
        <CaptureButton onPress={capture} disabled={capturing} />
      </View>
      <StampPreviewModal
        capture={pending}
        onDiscard={() => setPending(null)}
        onSaved={(item) => {
          setPending(null);
          onCollected?.(item);
        }}
        renderViewer={(draft, { onDraftChange, onClose }) => (
          <PostcardViewerScreen stamp={draft} onDraftChange={onDraftChange} onClose={onClose} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.ink },
  shutter: { position: 'absolute', bottom: 130, left: 0, right: 0, alignItems: 'center' },
  center: { flex: 1, backgroundColor: COLORS.paper, alignItems: 'center', justifyContent: 'center', padding: 32 },
  message: { fontFamily: FONTS.serif, fontSize: 17, color: COLORS.ink, textAlign: 'center', marginBottom: 20 },
  permissionButton: { backgroundColor: COLORS.ink, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 28 },
  permissionText: { color: COLORS.paper, fontWeight: '600' },
});

