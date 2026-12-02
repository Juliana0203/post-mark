import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useStamps } from '../context/StampsContext';
import { deleteAudioCapsule } from '../services/audioCapsuleService';
import { discardTempImage } from '../services/shareService';
import { formatWeatherTag } from '../services/weatherService';
import { COLORS, FONTS } from '../theme/tokens';
import type { DraftStamp, PendingCapture, PostmarkStyle, StampItem, StampPatch } from '../types/stamp';
import { postalCoordinates } from '../utils/coordinateFormatter';
import { formatPostalDate } from '../utils/dateFormatter';
import type { AudioCapsuleUpdate } from './postcards/InkAudioWaveform';
import { ExportModal } from './export/ExportModal';
import { PostcardCard } from './postcards/PostcardCard';
import { StampRevealAnimation } from './stamps/StampRevealAnimation';
import { VintagePostmarkVariant } from './stamps/VintagePostmarkVariants';

type ViewMode = 'stamp' | 'postcard';

interface ViewerCallbacks {
  onDraftChange: (patch: StampPatch) => void;
  onClose: () => void;
}

interface Props {
  capture: PendingCapture | null;
  onDiscard: () => void;
  onSaved: (item: StampItem) => void;
  /** Renderiza el visor interactivo sin invertir la dependencia componentes -> pantallas. */
  renderViewer?: (stamp: DraftStamp, callbacks: ViewerCallbacks) => ReactNode;
}

interface ContentProps {
  capture: PendingCapture;
  onDiscard: () => void;
  onSaved: (item: StampItem) => void;
  renderViewer?: Props['renderViewer'];
}

function StampPreviewContent({ capture, onDiscard, onSaved, renderViewer }: ContentProps) {
  const { collectStamp } = useStamps();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>('stamp');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [draftNote, setDraftNote] = useState(capture.note ?? '');
  const [draftStyle, setDraftStyle] = useState<PostmarkStyle>(capture.postmarkStyle ?? 'classic');
  const [draftFavorite, setDraftFavorite] = useState(false);
  const [draftAudio, setDraftAudio] = useState<AudioCapsuleUpdate>({
    audioUri: capture.audioUri,
    audioDurationMs: capture.audioDurationMs,
    waveformSamples: capture.waveformSamples,
  });
  const { width: screenWidth } = useWindowDimensions();

  const handleAudioChange = (next: AudioCapsuleUpdate) => {
    setDraftAudio((prev) => {
      if (prev.audioUri && prev.audioUri !== next.audioUri) {
        void deleteAudioCapsule(prev.audioUri);
      }
      return next;
    });
  };

  const handleDraftChange = (patch: StampPatch) => {
    if (patch.note !== undefined) setDraftNote(patch.note);
    if (patch.postmarkStyle !== undefined) setDraftStyle(patch.postmarkStyle);
    if (patch.isFavorite !== undefined) setDraftFavorite(patch.isFavorite);
    if ('audioUri' in patch || 'audioDurationMs' in patch || 'waveformSamples' in patch) {
      handleAudioChange({
        audioUri: patch.audioUri,
        audioDurationMs: patch.audioDurationMs,
        waveformSamples: patch.waveformSamples,
      });
    }
  };

  const handleDiscard = () => {
    if (saving) return;
    void discardTempImage(capture.imageUri);
    if (draftAudio.audioUri) void deleteAudioCapsule(draftAudio.audioUri);
    onDiscard();
  };

  const collect = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    try {
      const item = await collectStamp({
        ...capture,
        note: draftNote.trim() ? draftNote : undefined,
        postmarkStyle: draftStyle,
        isFavorite: draftFavorite,
        ...draftAudio,
      });
      onSaved(item);
    } catch {
      setError('No se pudo guardar la estampilla. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const loc = capture.location;
  const destination = loc.placeName ?? loc.city;
  const stampWidth = screenWidth * 0.56;
  const postmarkSize = stampWidth * 0.6;
  const seed = capture.timestamp;
  const coordinates = postalCoordinates(loc.latitude, loc.longitude);
  const draftStamp: DraftStamp = {
    ...capture,
    note: draftNote || undefined,
    postmarkStyle: draftStyle,
    isFavorite: draftFavorite,
    ...draftAudio,
  };

  if (viewerOpen && renderViewer) {
    return <>{renderViewer(draftStamp, { onDraftChange: handleDraftChange, onClose: () => setViewerOpen(false) })}</>;
  }

  return (
    <View style={styles.container}>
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
          <StampRevealAnimation
            width={stampWidth}
            imageUri={capture.imageUri}
            country={loc.country}
            isoCountryCode={loc.isoCountryCode}
            seed={seed}
            postmarkOffset={postmarkSize * 0.3}
            shineActive={mode === 'stamp' && revealed}
            skipAnimation={revealed}
            onRevealComplete={() => setRevealed(true)}
            postmark={
              <VintagePostmarkVariant
                variant={draftStyle}
                cityName={loc.city}
                countryName={loc.country}
                date={capture.timestamp}
                coordinatesText={coordinates}
                weather={capture.weather}
                size={postmarkSize}
                seed={seed}
              />
            }
          />
        ) : (
          <>
            <PostcardCard stamp={draftStamp} width={screenWidth * 0.9} onAudioChange={handleAudioChange} />
            {renderViewer ? (
              <Pressable style={styles.viewerButton} onPress={() => setViewerOpen(true)}>
                <Ionicons name="expand-outline" size={16} color={COLORS.ink} />
                <Text style={styles.viewerText}>Abrir visor interactivo</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
      <View style={styles.label}>
        <Text style={styles.destination} numberOfLines={1}>{destination}</Text>
        <Text style={styles.meta}>{formatPostalDate(capture.timestamp)} · {coordinates}</Text>
        {capture.weather ? <Text style={styles.weatherMeta}>{formatWeatherTag(capture.weather)}</Text> : null}
      </View>
      <Pressable
        style={styles.shareLink}
        onPress={() => setExportOpen(true)}
        disabled={saving}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Compartir o imprimir"
      >
        <Ionicons name="share-outline" size={15} color={COLORS.inkDark} />
        <Text style={styles.shareLinkText}>Compartir / Imprimir</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable style={[styles.button, styles.secondary]} onPress={handleDiscard} disabled={saving}>
          <Ionicons name="close" size={18} color={COLORS.ink} />
          <Text style={styles.secondaryText}>Descartar</Text>
        </Pressable>
        <Pressable style={[styles.button, styles.primary]} onPress={collect} disabled={saving}>
          {saving ? <ActivityIndicator color={COLORS.paper} /> : <Ionicons name="bookmark" size={18} color={COLORS.paper} />}
          <Text style={styles.primaryText}>Coleccionar</Text>
        </Pressable>
      </View>

      <ExportModal
        visible={exportOpen}
        stamp={draftStamp}
        initialFormat={mode === 'stamp' ? 'stamp' : 'social'}
        onClose={() => setExportOpen(false)}
      />
    </View>
  );
}

export function StampPreviewModal({ capture, onDiscard, onSaved, renderViewer }: Props) {
  const handleRequestClose = () => {
    if (capture) void discardTempImage(capture.imageUri);
    onDiscard();
  };

  return (
    <Modal visible={capture !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleRequestClose}>
      <GestureHandlerRootView style={styles.modalRoot}>
        {capture ? (
          <StampPreviewContent
            key={`${capture.timestamp}:${capture.imageUri}`}
            capture={capture}
            onDiscard={onDiscard}
            onSaved={onSaved}
            renderViewer={renderViewer}
          />
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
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
  weatherMeta: {
    marginTop: 3,
    fontFamily: FONTS.mono,
    fontSize: 11,
    letterSpacing: 1.4,
    color: COLORS.inkPostmark,
    opacity: 0.82,
  },
  shareLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
  },
  shareLinkText: { color: COLORS.inkDark, fontSize: 12.5, fontWeight: '600' },
  error: { color: COLORS.crimson, marginTop: 16, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 22, paddingVertical: 14, borderRadius: 28, minWidth: 140,
  },
  secondary: { borderWidth: 1, borderColor: COLORS.ink },
  secondaryText: { color: COLORS.ink, fontWeight: '600' },
  primary: { backgroundColor: COLORS.ink },
  primaryText: { color: COLORS.paper, fontWeight: '600' },
});
