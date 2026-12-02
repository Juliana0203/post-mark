import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EXPORT_HEIGHT, EXPORT_WIDTH, ExportPostcardCanvas } from '../components/postcards/ExportPostcardCanvas';
import type { AudioCapsuleUpdate } from '../components/postcards/InkAudioWaveform';
import { InteractivePostcard, type InteractivePostcardHandle } from '../components/postcards/InteractivePostcard';
import { PostcardActionsBar } from '../components/postcards/PostcardActionsBar';
import { PostmarkStylePicker } from '../components/stamps/VintagePostmarkVariants';
import { useStamps } from '../context/StampsContext';
import { deleteAudioCapsule } from '../services/audioCapsuleService';
import { COLORS } from '../theme/tokens';
import type { DraftStamp, PostmarkStyle, StampPatch } from '../types/stamp';

interface Props {
  stamp: DraftStamp;
  onClose: () => void;
  /** Recibe cambios cuando el visor se abre desde la vista previa (antes de coleccionar). */
  onDraftChange?: (patch: StampPatch) => void;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function PostcardViewerScreen({ stamp, onClose, onDraftChange }: Props) {
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const { patchStamp } = useStamps();
  const postcard = useRef<InteractivePostcardHandle>(null);
  const exportRef = useRef<View>(null);
  const [note, setNote] = useState(stamp.note ?? '');
  const [postmarkStyle, setPostmarkStyle] = useState<PostmarkStyle>(stamp.postmarkStyle ?? 'classic');
  const [isFavorite, setIsFavorite] = useState(stamp.isFavorite);
  const [audio, setAudio] = useState<AudioCapsuleUpdate>({
    audioUri: stamp.audioUri,
    audioDurationMs: stamp.audioDurationMs,
    waveformSamples: stamp.waveformSamples,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const onNoteCommit = useCallback(
    (value: string) => {
      setNote(value);
      if (stamp.id) void patchStamp(stamp.id, { note: value }).catch(() => undefined);
      else onDraftChange?.({ note: value });
    },
    [onDraftChange, patchStamp, stamp.id],
  );

  const onStyleChange = useCallback(
    (value: PostmarkStyle) => {
      setPostmarkStyle(value);
      if (stamp.id) void patchStamp(stamp.id, { postmarkStyle: value }).catch(() => undefined);
      else onDraftChange?.({ postmarkStyle: value });
    },
    [onDraftChange, patchStamp, stamp.id],
  );

  const onAudioChange = useCallback(
    (next: AudioCapsuleUpdate) => {
      setAudio((prev) => {
        if (prev.audioUri && prev.audioUri !== next.audioUri) {
          void deleteAudioCapsule(prev.audioUri);
        }
        return next;
      });
      if (stamp.id) void patchStamp(stamp.id, next).catch(() => undefined);
      else onDraftChange?.(next);
    },
    [onDraftChange, patchStamp, stamp.id],
  );

  const toggleFavorite = useCallback(() => {
    const next = !isFavorite;
    setIsFavorite(next);
    Haptics.selectionAsync().catch(() => undefined);
    if (stamp.id) void patchStamp(stamp.id, { isFavorite: next }).catch(() => undefined);
    else onDraftChange?.({ isFavorite: next });
  }, [isFavorite, onDraftChange, patchStamp, stamp.id]);

  // Cierra el teclado (confirma la nota), monta el lienzo bajo demanda y espera a que pinte.
  const beforeCapture = useCallback(async () => {
    Keyboard.dismiss();
    await sleep(120);
    setExporting(true);
    await sleep(250);
  }, []);

  const afterCapture = useCallback(() => {
    setExporting(false);
  }, []);

  const currentStamp = { ...stamp, note, postmarkStyle, isFavorite, ...audio };
  const cardWidth = Math.min(width * 0.92, 460);

  return (
    <GestureHandlerRootView style={styles.root}>
      <View style={[styles.topBar, { paddingTop: top + 12 }]}>
        <Pressable style={styles.iconButton} onPress={onClose} hitSlop={12} accessibilityLabel="Cerrar visor">
          <Ionicons name="close" size={22} color={COLORS.paperLightOnDark} />
        </Pressable>
        <Pressable
          style={styles.iconButton}
          onPress={toggleFavorite}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityState={{ selected: isFavorite }}
          accessibilityLabel={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={21}
            color={isFavorite ? COLORS.crimson : COLORS.paperLightOnDark}
          />
        </Pressable>
      </View>

      <View style={styles.stage}>
        <InteractivePostcard
          ref={postcard}
          stamp={currentStamp}
          width={cardWidth}
          tapToFlip={false}
          onNoteCommit={onNoteCommit}
          onAudioChange={onAudioChange}
        />
        <PostmarkStylePicker value={postmarkStyle} onChange={onStyleChange} />
      </View>

      <View style={[styles.footer, { paddingBottom: bottom + 16 }]}>
        <View style={styles.flipRow}>
          <Pressable style={styles.flip} onPress={() => postcard.current?.flip()} accessibilityLabel="Voltear postal">
            <Ionicons name="sync-outline" size={24} color={COLORS.paperLightOnDark} />
          </Pressable>
        </View>

        <PostcardActionsBar
          captureTarget={exportRef}
          size={{ width: EXPORT_WIDTH, height: EXPORT_HEIGHT }}
          beforeCapture={beforeCapture}
          afterCapture={afterCapture}
          onToast={setToast}
        />

        <View style={styles.pill}>
          <Text style={styles.pillText}>Inclina tu teléfono para explorar el brillo • Desliza para voltear</Text>
        </View>
      </View>

      {toast ? (
        <Animated.View entering={FadeInDown} exiting={FadeOutDown} style={[styles.toast, { bottom: bottom + 116 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      ) : null}

      {/* Fuera de pantalla: montado bajo demanda solo durante la captura. */}
      {exporting ? (
        <View pointerEvents="none" style={styles.offscreen}>
          <ExportPostcardCanvas ref={exportRef} stamp={currentStamp} />
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.darkStage },
  topBar: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.overlayLight,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingVertical: 12 },
  footer: { paddingHorizontal: 16, gap: 14, alignItems: 'center' },
  flipRow: { width: '100%', alignItems: 'flex-end', paddingHorizontal: 4 },
  flip: {
    width: 50, height: 50, borderRadius: 25,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.overlayLightMid,
  },
  pill: {
    paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 16, backgroundColor: COLORS.overlayLightSubtle, maxWidth: '96%',
  },
  pillText: { color: COLORS.paperHintOnDark, fontSize: 11, textAlign: 'center' },
  toast: {
    position: 'absolute', alignSelf: 'center', backgroundColor: COLORS.overlayToast,
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20,
  },
  toastText: { color: COLORS.ink, fontWeight: '600', fontSize: 13 },
  offscreen: { position: 'absolute', left: -5000, top: 0 },
});
