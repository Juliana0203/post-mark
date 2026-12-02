import {
  AudioModule,
  createAudioPlayer,
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioRecorder,
  type AudioStatus,
  type RecordingOptions,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export const MAX_CAPSULE_DURATION_SEC = 15;
export const MAX_CAPSULE_DURATION_MS = MAX_CAPSULE_DURATION_SEC * 1000;
export const WAVEFORM_BAR_COUNT = 28;
const MIN_AMPLITUDE = 0.1;
const MAX_AMPLITUDE = 1.0;
const METERING_POLL_MS = 120;

export interface RecordedAudioCapsule {
  uri: string;
  durationMs: number;
  meteringSamples: number[];
}

export interface MicrophonePermissionResult {
  granted: boolean;
  canAskAgain: boolean;
}

export class MicrophonePermissionError extends Error {
  readonly canAskAgain: boolean;

  constructor(canAskAgain: boolean) {
    super('Permiso de micrófono denegado');
    this.name = 'MicrophonePermissionError';
    this.canAskAgain = canAskAgain;
  }
}

interface RecordingSession {
  startedAt: number;
  samples: number[];
  timer: ReturnType<typeof setInterval> | null;
}

const activeSessions = new WeakMap<AudioRecorder, RecordingSession>();
const activeSubscriptions = new WeakMap<AudioPlayer, { remove: () => void }>();

function newAudioId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Convierte una lectura dBFS del micrófono (≈ -60..0 dB) a amplitud normalizada [0.1, 1.0]. */
export function normalizeMeteringDb(db: number | undefined): number {
  if (typeof db !== 'number' || !Number.isFinite(db)) return 0.25;
  const clamped = Math.max(-60, Math.min(0, db));
  const linear = (clamped + 60) / 60;
  // Curva suave para que las voces y ambientes moderados dibujen una onda expresiva.
  const shaped = Math.pow(linear, 1.25);
  const value = MIN_AMPLITUDE + shaped * (MAX_AMPLITUDE - MIN_AMPLITUDE);
  return Number(Math.max(MIN_AMPLITUDE, Math.min(MAX_AMPLITUDE, value)).toFixed(3));
}

/**
 * Remuestrea cualquier cantidad de lecturas de amplitud a `targetCount` barras (24..30)
 * estrictamente dentro de [0.1, 1.0] para dibujar la onda sonora impresa en tinta.
 */
export function resampleWaveform(rawSamples: number[], targetCount = WAVEFORM_BAR_COUNT): number[] {
  const count = Math.max(1, Math.trunc(targetCount));
  const valid = rawSamples.filter((v) => typeof v === 'number' && Number.isFinite(v));

  if (valid.length === 0) {
    // Perfil acústico sobrio de respaldo si la plataforma no reporta metering en vivo.
    return Array.from({ length: count }, (_, i) => {
      const phase = (i / Math.max(1, count - 1)) * Math.PI;
      const env = 0.24 + Math.sin(phase) * 0.34 + Math.abs(Math.sin(i * 1.7)) * 0.22;
      return Number(Math.max(MIN_AMPLITUDE, Math.min(MAX_AMPLITUDE, env)).toFixed(3));
    });
  }

  if (valid.length === 1) {
    const v = Number(Math.max(MIN_AMPLITUDE, Math.min(MAX_AMPLITUDE, valid[0])).toFixed(3));
    return Array.from({ length: count }, () => v);
  }

  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * valid.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * valid.length) / count));
    let sum = 0;
    let seen = 0;
    for (let j = start; j < Math.min(end, valid.length); j++) {
      sum += valid[j];
      seen += 1;
    }
    const avg = seen > 0 ? sum / seen : valid[Math.min(start, valid.length - 1)];
    return Number(Math.max(MIN_AMPLITUDE, Math.min(MAX_AMPLITUDE, avg)).toFixed(3));
  });
}

/** Formatea una duración en milisegundos como `0:12`. */
export function formatAudioDuration(durationMs: number): string {
  const safeMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  const totalSeconds = Math.min(MAX_CAPSULE_DURATION_SEC, Math.round(safeMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Aplana las opciones de grabación de expo-audio para el constructor nativo de AudioRecorder. */
function buildPlatformRecordingOptions(options: RecordingOptions): Partial<RecordingOptions> {
  const common = {
    extension: options.extension,
    sampleRate: options.sampleRate,
    numberOfChannels: options.numberOfChannels,
    bitRate: options.bitRate,
    isMeteringEnabled: true,
  };
  if (Platform.OS === 'ios') {
    return { ...common, directory: options.directory, ...options.ios } as Partial<RecordingOptions>;
  }
  if (Platform.OS === 'android') {
    return { ...common, directory: options.directory, ...options.android } as Partial<RecordingOptions>;
  }
  return { ...common, ...options.web } as Partial<RecordingOptions>;
}

/** Solicita permiso de micrófono de forma defensiva sin lanzar excepciones inesperadas. */
export async function requestMicrophonePermission(): Promise<MicrophonePermissionResult> {
  try {
    const current = await getRecordingPermissionsAsync();
    if (current.granted) return { granted: true, canAskAgain: true };
    if (current.canAskAgain === false) return { granted: false, canAskAgain: false };
    const requested = await requestRecordingPermissionsAsync();
    return {
      granted: Boolean(requested.granted),
      canAskAgain: requested.canAskAgain !== false,
    };
  } catch {
    return { granted: false, canAskAgain: false };
  }
}

async function restorePlaybackAudioMode(): Promise<void> {
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Nunca rompe el flujo principal si falla la restauración de sesión.
  }
}

/**
 * Configura la sesión de audio para grabación en iOS/Android, solicita permisos
 * e inicia una cápsula de voz en formato `.m4a` con medición de amplitud en vivo.
 */
export async function startRecording(
  onMetering?: (level: number, elapsedMs: number) => void,
): Promise<AudioRecorder> {
  const permission = await requestMicrophonePermission();
  if (!permission.granted) {
    throw new MicrophonePermissionError(permission.canAskAgain);
  }

  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
    shouldRouteThroughEarpiece: false,
    interruptionMode: 'doNotMix',
  });

  const preset: RecordingOptions = {
    ...RecordingPresets.HIGH_QUALITY,
    extension: '.m4a',
    isMeteringEnabled: true,
  };

  const nativeAudio = AudioModule;
  const recorder = new nativeAudio.AudioRecorder(buildPlatformRecordingOptions(preset));
  try {
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: MAX_CAPSULE_DURATION_SEC });
  } catch (error) {
    await restorePlaybackAudioMode();
    try {
      recorder.release();
    } catch {
      // Ignora error de limpieza.
    }
    throw error;
  }

  const session: RecordingSession = {
    startedAt: Date.now(),
    samples: [],
    timer: null,
  };

  session.timer = setInterval(() => {
    try {
      const status = recorder.getStatus();
      const elapsedMs = status.durationMillis > 0 ? status.durationMillis : Date.now() - session.startedAt;
      const level = normalizeMeteringDb(status.metering);
      session.samples.push(level);
      onMetering?.(level, elapsedMs);
    } catch {
      // Ignora lecturas intermitentes si el grabador está cerrándose.
    }
  }, METERING_POLL_MS);

  activeSessions.set(recorder, session);
  return recorder;
}

/**
 * Detiene la grabación, mueve el archivo `.m4a` al almacenamiento persistente de la app
 * y devuelve la URI local, la duración y 28 muestras normalizadas (0.1..1.0).
 */
export async function stopRecording(recording: AudioRecorder): Promise<RecordedAudioCapsule> {
  const session = activeSessions.get(recording);
  if (session?.timer) clearInterval(session.timer);
  activeSessions.delete(recording);

  let statusDuration = 0;
  try {
    const status = recording.getStatus();
    statusDuration = status.durationMillis;
    if (typeof status.metering === 'number') {
      session?.samples.push(normalizeMeteringDb(status.metering));
    }
  } catch {
    // Usa tiempo transcurrido como respaldo.
  }

  try {
    await recording.stop();
  } finally {
    await restorePlaybackAudioMode();
  }

  const sourceUri = recording.uri;
  try {
    recording.release();
  } catch {
    // Ignora fallo al liberar el objeto nativo.
  }

  if (!sourceUri) {
    throw new Error('No se generó ningún archivo de audio.');
  }

  const docDir = FileSystem.documentDirectory;
  if (!docDir) {
    throw new Error('El directorio de documentos no está disponible.');
  }

  const audioDir = `${docDir}audio/`;
  await FileSystem.makeDirectoryAsync(audioDir, { intermediates: true });
  const destination = `${audioDir}capsule-${newAudioId()}.m4a`;

  try {
    await FileSystem.moveAsync({ from: sourceUri, to: destination });
  } catch {
    await FileSystem.copyAsync({ from: sourceUri, to: destination });
    await FileSystem.deleteAsync(sourceUri, { idempotent: true }).catch(() => undefined);
  }

  const fallbackElapsed = session ? Date.now() - session.startedAt : 0;
  const durationMs = Math.max(
    400,
    Math.min(MAX_CAPSULE_DURATION_MS, Math.round(statusDuration > 0 ? statusDuration : fallbackElapsed)),
  );
  const meteringSamples = resampleWaveform(session?.samples ?? [], WAVEFORM_BAR_COUNT);

  return { uri: destination, durationMs, meteringSamples };
}

/** Cancela y descarta una grabación en curso sin conservar archivo temporal. */
export async function cancelRecording(recording: AudioRecorder): Promise<void> {
  const session = activeSessions.get(recording);
  if (session?.timer) clearInterval(session.timer);
  activeSessions.delete(recording);

  try {
    if (recording.isRecording) await recording.stop();
  } catch {
    // Ignora error si ya se había detenido.
  }

  const uri = recording.uri;
  try {
    recording.release();
  } catch {
    // Ignora error al liberar.
  }
  await restorePlaybackAudioMode();
  if (uri) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}

/** Elimina de disco una cápsula de audio persistida o descartada. */
export async function deleteAudioCapsule(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

/**
 * Reproduce la cápsula de audio por el altavoz principal y notifica el progreso (0..1)
 * para iluminar progresivamente la onda sonora impresa en tinta.
 */
export async function playAudioCapsule(
  uri: string,
  onProgress?: (progress: number) => void,
  onFinish?: () => void,
): Promise<AudioPlayer> {
  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
    shouldRouteThroughEarpiece: false,
    interruptionMode: 'doNotMix',
  });

  const player = createAudioPlayer(uri, { updateInterval: 60 });
  player.volume = 1;

  const subscription = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
    if (status.didJustFinish) {
      onProgress?.(1);
      onFinish?.();
      return;
    }
    if (status.duration > 0) {
      const progress = Math.max(0, Math.min(1, status.currentTime / status.duration));
      onProgress?.(progress);
    }
  });

  activeSubscriptions.set(player, subscription);
  player.play();
  return player;
}

/** Detiene y libera un reproductor creado con `playAudioCapsule`. */
export function releaseAudioPlayback(player: AudioPlayer | null): void {
  if (!player) return;
  const sub = activeSubscriptions.get(player);
  if (sub) {
    try {
      sub.remove();
    } catch {
      // Ignora error al remover suscripción.
    }
    activeSubscriptions.delete(player);
  }
  try {
    player.pause();
    player.remove();
  } catch {
    // Ignora error al liberar reproductor.
  }
}
