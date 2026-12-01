import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useStamps } from '../context/StampsContext';
import { COLORS, FONTS } from '../theme/tokens';
import type { PendingCapture, StampItem } from '../types/stamp';
import { postalCoordinates } from '../utils/coordinateFormatter';
import { formatPostalDate } from '../utils/dateFormatter';
import { PostcardCard } from './postcards/PostcardCard';
import { PostcardViewerScreen } from '../screens/PostcardViewerScreen';
import { HolographicShine } from './stamps/HolographicShine';
import { StampCard, STAMP_ASPECT } from './stamps/StampCard';
import { VintagePostmark } from './stamps/VintagePostmark';

type ViewMode = 'stamp' | 'postcard';

interface Props {
  capture: PendingCapture | null;
  onDiscard: () => void;
  onSaved: (item: StampItem) => void;
}

export function StampPreviewModal({ capture, onDiscard, onSaved }: Props) {
  const { collectStamp } = useStamps();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>('stamp');
  const [viewerCapture, setViewerCapture] = useState<PendingCapture | null>(null);
  const viewerOpen = capture !== null && viewerCapture === capture;
  const { width: screenWidth } = useWindowDimensions();

  const collect = async () => {
    if (!capture || saving) return;
    setSaving(true);
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    try {
      const item = await collectStamp({ ...capture, isFavorite: false });
      onSaved(item);
    } catch {
      setError('No se pudo guardar la estampilla. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const loc = capture?.location;
  const destination = loc ? loc.placeName ?? loc.city : '';
  const stampWidth = screenWidth * 0.56;
  const postmarkSize = stampWidth * 0.6;
  const seed = capture?.timestamp;
  const coordinates = loc ? postalCoordinates(loc.latitude, loc.longitude) : '';

  return (
    <Modal visible={capture !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onDiscard}>
      {viewerOpen && capture ? (
        <PostcardViewerScreen stamp={{ ...capture, isFavorite: false }} onClose={() => setViewerCapture(null)} />
      ) : (
      <View style={styles.container}>
        {capture && loc && (
          <>
            <View style={styles.toggle}>
              {(['stamp', 'postcard'] as const).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} style={[styles.toggleItem, mode === m && styles.toggleActive]}>
                  <Text style={[styles.toggleText, mode === m && styles.toggleTextActive]}>
                    {m === 'stamp' ? 'Estampilla' : 'Postal'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.stage}>
              {mode === 'stamp' ? (
                <View style={{ width: stampWidth, height: stampWidth * STAMP_ASPECT }}>
                  <HolographicShine width={stampWidth} height={stampWidth * STAMP_ASPECT} active={capture !== null && mode === 'stamp'}>
                    <StampCard imageUri={capture.imageUri} country={loc.country} width={stampWidth} seed={seed} />
                  </HolographicShine>
                  <View pointerEvents="none" style={{ position: 'absolute', right: -postmarkSize * 0.3, bottom: -postmarkSize * 0.3 }}>
                    <VintagePostmark
                      cityName={loc.city}
                      countryName={loc.country}
                      date={capture.timestamp}
                      coordinatesText={coordinates}
                      size={postmarkSize}
                      seed={seed}
                    />
                  </View>
                </View>
              ) : (
                <>
                  <PostcardCard stamp={{ ...capture, isFavorite: false }} width={screenWidth * 0.9} />
                  <Pressable style={styles.viewerButton} onPress={() => setViewerCapture(capture)}>
                    <Ionicons name="expand-outline" size={16} color={COLORS.ink} />
                    <Text style={styles.viewerText}>Abrir visor interactivo</Text>
                  </Pressable>
                </>
              )}
            </View>
            <View style={styles.label}>
              <Text style={styles.destination} numberOfLines={1}>{destination}</Text>
              <Text style={styles.meta}>{formatPostalDate(capture.timestamp)} · {coordinates}</Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              <Pressable style={[styles.button, styles.secondary]} onPress={onDiscard} disabled={saving}>
                <Ionicons name="close" size={18} color={COLORS.ink} />
                <Text style={styles.secondaryText}>Descartar</Text>
              </Pressable>
              <Pressable style={[styles.button, styles.primary]} onPress={collect} disabled={saving}>
                {saving ? <ActivityIndicator color={COLORS.paper} /> : <Ionicons name="bookmark" size={18} color={COLORS.paper} />}
                <Text style={styles.primaryText}>Coleccionar</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.paper, alignItems: 'center', justifyContent: 'center', padding: 24 },
  toggle: { flexDirection: 'row', borderWidth: 1, borderColor: COLORS.ink, borderRadius: 20, overflow: 'hidden', marginBottom: 24 },
  toggleItem: { paddingHorizontal: 20, paddingVertical: 8 },
  toggleActive: { backgroundColor: COLORS.ink },
  toggleText: { color: COLORS.ink, fontWeight: '600' },
  toggleTextActive: { color: COLORS.paper },
  stage: { minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  viewerButton: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, padding: 8 },
  viewerText: { color: COLORS.ink, fontWeight: '600', fontSize: 13 },
  label: { marginTop: 20, alignItems: 'center', gap: 2 },
  destination: { fontFamily: FONTS.serif, fontSize: 20, fontWeight: '600', color: COLORS.ink },
  meta: { fontSize: 12, letterSpacing: 1.2, color: COLORS.inkBody },
  error: { color: COLORS.crimson, marginTop: 16, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 32 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 22, paddingVertical: 14, borderRadius: 28, minWidth: 140,
  },
  secondary: { borderWidth: 1, borderColor: COLORS.ink },
  secondaryText: { color: COLORS.ink, fontWeight: '600' },
  primary: { backgroundColor: COLORS.ink },
  primaryText: { color: COLORS.paper, fontWeight: '600' },
});




