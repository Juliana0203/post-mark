import { Ionicons } from '@expo/vector-icons';
import type { AudioPlayer, AudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import {
  cancelRecording,
  deleteAudioCapsule,
  formatAudioDuration,
  MAX_CAPSULE_DURATION_SEC,
  MicrophonePermissionError,
  playAudioCapsule,
  releaseAudioPlayback,
  resampleWaveform,
  startRecording,
  stopRecording,
  WAVEFORM_BAR_COUNT,
} from '../../services/audioCapsuleService';
import { COLORS, FONTS } from '../../theme/tokens';

export interface AudioCapsuleUpdate {
  audioUri?: string;
  audioDurationMs?: number;
  waveformSamples?: number[];
}

interface Props {
  audioUri?: string;
  durationMs?: number;
  waveformSamples?: number[];
  /** Permite grabar, reemplazar o borrar la cápsula (false en exportación PNG). */
  editable?: boolean;
  /** Ancho de referencia de la postal para escalar tipografía e íconos con precisión. */
  postcardWidth: number;
  onAudioChange?: (audio: AudioCapsuleUpdate) => void;
}

const INK_BASE = '#2C221E';
const WAVE_SVG_WIDTH = 140;
const WAVE_SVG_HEIGHT = 24;

/**
 * Cápsula de voz impresa en tinta para el reverso de la postal.
 * Soporta grabación con cuenta regresiva de 15 s, onda SVG impresa y reproducción con avance.
 */
export function InkAudioWaveform({
  audioUri,
  durationMs,
  waveformSamples,
  editable = true,
  postcardWidth,
  onAudioChange,
}: Props) {
  const [isRecording, setIsRecording] = useState(false);
  const [remainingSec, setRemainingSec] = useState(MAX_CAPSULE_DURATION_SEC);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array.from({ length: 14 }, () => 0.16));
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const recorderRef = useRef<AudioRecorder | null>(null);
  const stoppingRef = useRef(false);
  const playerRef = useRef<AudioPlayer | null>(null);
  const onAudioChangeRef = useRef(onAudioChange);
  const pulse = useSharedValue(1);

  useEffect(() => {
    onAudioChangeRef.current = onAudioChange;
  }, [onAudioChange]);

  // Pulso visual del indicador de grabación en el hilo nativo de UI.
  useEffect(() => {
    if (!isRecording) {
      cancelAnimation(pulse);
      pulse.set(1);
      return;
    }
    pulse.set(withRepeat(withSequence(withTiming(0.25, { duration: 480 }), withTiming(1, { duration: 480 })), -1));
    return () => cancelAnimation(pulse);
  }, [isRecording, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const stopPlayback = useCallback(() => {
    releaseAudioPlayback(playerRef.current);
    playerRef.current = null;
    setIsPlaying(false);
    setProgress(0);
  }, []);

  const finishRecording = useCallback(async () => {
    const active = recorderRef.current;
    if (!active || stoppingRef.current) return;
    stoppingRef.current = true;
    recorderRef.current = null;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);

    try {
      const capsule = await stopRecording(active);
      setIsRecording(false);
      setRemainingSec(MAX_CAPSULE_DURATION_SEC);
      onAudioChangeRef.current?.({
        audioUri: capsule.uri,
        audioDurationMs: capsule.durationMs,
        waveformSamples: capsule.meteringSamples,
      });
    } catch {
      setIsRecording(false);
      setRemainingSec(MAX_CAPSULE_DURATION_SEC);
      Alert.alert('Audio', 'No se pudo guardar la grabación. Inténtalo de nuevo.');
    } finally {
      stoppingRef.current = false;
    }
  }, []);

  // Cuenta regresiva de 15 s que detiene automáticamente la grabación al llegar a 0.
  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          void finishRecording();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [finishRecording, isRecording]);

  // Limpia grabaciones o reproductores activos si el reverso se desmonta.
  useEffect(() => {
    return () => {
      releaseAudioPlayback(playerRef.current);
      playerRef.current = null;
      const active = recorderRef.current;
      if (active) {
        recorderRef.current = null;
        void cancelRecording(active);
      }
    };
  }, []);

  // Detiene la reproducción si cambia la URI de audio guardada.
  useEffect(() => {
    return () => {
      releaseAudioPlayback(playerRef.current);
      playerRef.current = null;
    };
  }, [audioUri]);

  const handleStartRecording = useCallback(async () => {
    if (isRecording || stoppingRef.current) return;
    stopPlayback();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    try {
      setRemainingSec(MAX_CAPSULE_DURATION_SEC);
      setLiveBars(Array.from({ length: 14 }, () => 0.16));
      const recorder = await startRecording((level) => {
        setLiveBars((prev) => [...prev.slice(1), level]);
      });
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch (error) {
      if (error instanceof MicrophonePermissionError) {
        Alert.alert(
          'Micrófono desactivado',
          'Permite el acceso al micrófono para grabar sonidos ambientales y cápsulas de voz en tus postales.',
          error.canAskAgain
            ? [{ text: 'Entendido', style: 'cancel' }]
            : [
                { text: 'Ahora no', style: 'cancel' },
                { text: 'Abrir Ajustes', onPress: () => void Linking.openSettings() },
              ],
        );
      } else {
        Alert.alert('Audio', 'No se pudo iniciar la grabación de voz.');
      }
    }
  }, [isRecording, stopPlayback]);

  const handleTogglePlayback = useCallback(async () => {
    if (!audioUri) return;
    Haptics.selectionAsync().catch(() => undefined);

    const existing = playerRef.current;
    if (existing) {
      if (isPlaying) {
        existing.pause();
        setIsPlaying(false);
        return;
      }
      if (progress >= 0.99) {
        await existing.seekTo(0).catch(() => undefined);
        setProgress(0);
      }
      existing.play();
      setIsPlaying(true);
      return;
    }

    try {
      setProgress(0);
      setIsPlaying(true);
      const player = await playAudioCapsule(
        audioUri,
        (nextProgress) => setProgress(nextProgress),
        () => {
          setIsPlaying(false);
          setProgress(0);
          releaseAudioPlayback(playerRef.current);
          playerRef.current = null;
        },
      );
      playerRef.current = player;
    } catch {
      stopPlayback();
      Alert.alert('Audio', 'No se pudo reproducir la cápsula de voz.');
    }
  }, [audioUri, isPlaying, progress, stopPlayback]);

  const handleDeleteAudio = useCallback(() => {
    if (!audioUri) return;
    stopPlayback();
    Haptics.selectionAsync().catch(() => undefined);
    const toRemove = audioUri;
    onAudioChangeRef.current?.({
      audioUri: undefined,
      audioDurationMs: undefined,
      waveformSamples: undefined,
    });
    void deleteAudioCapsule(toRemove);
  }, [audioUri, stopPlayback]);

  const bars = useMemo(
    () =>
      waveformSamples && waveformSamples.length > 0
        ? resampleWaveform(waveformSamples, Math.min(30, Math.max(24, waveformSamples.length)))
        : resampleWaveform([], WAVEFORM_BAR_COUNT),
    [waveformSamples],
  );

  const fontSize = Math.max(8.5, Math.min(11, postcardWidth * 0.025));

  // Estado 2: Grabando con indicador pulsante, barras en vivo y contador regresivo de 15 s.
  if (isRecording) {
    const liveGap = 2;
    const liveBarW = (64 - liveGap * (liveBars.length - 1)) / liveBars.length;
    return (
      <View style={styles.recordingBox}>
        <Animated.View style={[styles.pulseDot, pulseStyle]} />
        <Text style={[styles.countdown, { fontSize }]}>{`0:${remainingSec.toString().padStart(2, '0')}`}</Text>
        <Svg width={64} height={18} viewBox="0 0 64 18" style={styles.liveWave}>
          {liveBars.map((amp, i) => {
            const h = Math.max(3, amp * 16);
            const y = (18 - h) / 2;
            return (
              <Rect
                key={i}
                x={i * (liveBarW + liveGap)}
                y={y}
                width={liveBarW}
                height={h}
                rx={liveBarW / 2}
                fill={COLORS.routeTerracotta}
                opacity={0.85}
              />
            );
          })}
        </Svg>
        <Pressable
          style={styles.stopButton}
          onPress={() => void finishRecording()}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Detener grabación de voz"
        >
          <Ionicons name="stop" size={11} color={COLORS.paper} />
        </Pressable>
      </View>
    );
  }

  // Estado 3: Cápsula guardada con onda sonora impresa en tinta y botón Play/Pausa.
  if (audioUri) {
    const gap = 2;
    const barWidth = (WAVE_SVG_WIDTH - gap * (bars.length - 1)) / bars.length;
    const activeBars = isPlaying || progress > 0 ? progress * bars.length : 0;

    return (
      <View style={styles.savedRow}>
        <Pressable
          style={styles.playPill}
          onPress={() => void handleTogglePlayback()}
          hitSlop={6}
          disabled={!editable && !audioUri}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pausar cápsula de voz' : 'Reproducir cápsula de voz'}
        >
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={11} color={COLORS.paperPostcard} />
        </Pressable>

        <Pressable
          style={styles.wavePressable}
          onPress={() => void handleTogglePlayback()}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Onda sonora de la cápsula de voz"
        >
          <Svg
            width="100%"
            height={WAVE_SVG_HEIGHT}
            viewBox={`0 0 ${WAVE_SVG_WIDTH} ${WAVE_SVG_HEIGHT}`}
            preserveAspectRatio="none"
          >
            {bars.map((amp, index) => {
              const barH = Math.max(3, amp * (WAVE_SVG_HEIGHT - 2));
              const y = (WAVE_SVG_HEIGHT - barH) / 2;
              const played = activeBars > 0 && index <= activeBars;
              return (
                <Rect
                  key={index}
                  x={index * (barWidth + gap)}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={barWidth / 2}
                  fill={played ? COLORS.inkNote : INK_BASE}
                  opacity={played ? 0.96 : isPlaying ? 0.32 : 0.78}
                />
              );
            })}
          </Svg>
        </Pressable>

        <Text style={[styles.duration, { fontSize: Math.max(8.5, fontSize - 0.5) }]}>
          {formatAudioDuration(durationMs ?? 0)}
        </Text>

        {editable ? (
          <Pressable
            style={styles.removeButton}
            onPress={handleDeleteAudio}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Eliminar cápsula de voz"
          >
            <Ionicons name="trash-outline" size={11} color={COLORS.inkMuted} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  // Estado 1: Sin audio (oculto en exportación PNG cuando no hay grabación).
  if (!editable) return null;

  return (
    <Pressable
      style={styles.recordButton}
      onPress={() => void handleStartRecording()}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Grabar sonido del lugar (15s)"
    >
      <Ionicons name="mic-outline" size={fontSize + 2} color={COLORS.routeTerracotta} />
      <Text style={[styles.recordText, { fontSize }]} numberOfLines={1}>
        Grabar sonido del lugar (15s)
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
    alignSelf: 'flex-start',
  },
  recordText: {
    color: COLORS.inkStamp,
    fontWeight: '600',
    flexShrink: 1,
  },
  recordingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.routeTerracotta,
    backgroundColor: COLORS.paperStamp,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.routeTerracotta,
  },
  countdown: {
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.routeTerracotta,
  },
  liveWave: {
    flexShrink: 1,
  },
  stopButton: {
    marginLeft: 'auto',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.routeTerracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderExport,
    backgroundColor: COLORS.paperStamp,
  },
  playPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: INK_BASE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wavePressable: {
    flex: 1,
    height: WAVE_SVG_HEIGHT,
    justifyContent: 'center',
  },
  duration: {
    fontFamily: FONTS.mono,
    color: INK_BASE,
    opacity: 0.85,
  },
  removeButton: {
    padding: 2,
  },
});
