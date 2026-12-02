import {
  AudioModule,
  createAudioPlayer,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import {
  formatAudioDuration,
  MAX_CAPSULE_DURATION_SEC,
  MicrophonePermissionError,
  normalizeMeteringDb,
  playAudioCapsule,
  releaseAudioPlayback,
  requestMicrophonePermission,
  resampleWaveform,
  startRecording,
  stopRecording,
  WAVEFORM_BAR_COUNT,
} from '../audioCapsuleService';

const mockPrepare = jest.fn(() => Promise.resolve());
const mockRecord = jest.fn();
const mockStop = jest.fn(() => Promise.resolve());
const mockRelease = jest.fn();
const mockGetStatus = jest.fn(() => ({
  canRecord: true,
  isRecording: true,
  durationMillis: 4200,
  mediaServicesDidReset: false,
  metering: -18,
  url: 'file:///cache/recording.m4a',
}));

const mockRecorderInstance = {
  uri: 'file:///cache/recording.m4a',
  isRecording: true,
  prepareToRecordAsync: mockPrepare,
  record: mockRecord,
  stop: mockStop,
  release: mockRelease,
  getStatus: mockGetStatus,
};

let statusCallback: ((status: { currentTime: number; duration: number; didJustFinish: boolean }) => void) | null = null;
const mockRemoveListener = jest.fn();
const mockPlay = jest.fn();
const mockPause = jest.fn();
const mockRemovePlayer = jest.fn();
const mockPlayerInstance = {
  volume: 1,
  play: mockPlay,
  pause: mockPause,
  remove: mockRemovePlayer,
  addListener: jest.fn((_event: string, cb: typeof statusCallback) => {
    statusCallback = cb;
    return { remove: mockRemoveListener };
  }),
};

jest.mock('expo-audio', () => ({
  AudioModule: {
    AudioRecorder: jest.fn(() => mockRecorderInstance),
  },
  RecordingPresets: {
    HIGH_QUALITY: {
      extension: '.m4a',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitRate: 128000,
      ios: {},
      android: {},
      web: {},
    },
  },
  getRecordingPermissionsAsync: jest.fn(),
  requestRecordingPermissionsAsync: jest.fn(),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => mockPlayerInstance),
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(() => Promise.resolve()),
  moveAsync: jest.fn(() => Promise.resolve()),
  copyAsync: jest.fn(() => Promise.resolve()),
  deleteAsync: jest.fn(() => Promise.resolve()),
}));

describe('audioCapsuleService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    statusCallback = null;
    (getRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true, canAskAgain: true });
    (requestRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true, canAskAgain: true });
  });

  describe('utilidades puras de onda y duración', () => {
    it('normaliza decibelios dBFS al rango [0.1, 1.0]', () => {
      expect(normalizeMeteringDb(-160)).toBe(0.1);
      expect(normalizeMeteringDb(-60)).toBe(0.1);
      expect(normalizeMeteringDb(0)).toBe(1.0);
      expect(normalizeMeteringDb(-24)).toBeGreaterThan(0.1);
      expect(normalizeMeteringDb(-24)).toBeLessThan(1.0);
      expect(normalizeMeteringDb(undefined)).toBe(0.25);
    });

    it('remuestrea cualquier serie a 28 barras estrictamente dentro de [0.1, 1.0]', () => {
      expect(WAVEFORM_BAR_COUNT).toBeGreaterThanOrEqual(24);
      expect(WAVEFORM_BAR_COUNT).toBeLessThanOrEqual(30);

      const fromMany = resampleWaveform([0.05, 0.2, 0.5, 0.9, 1.4, 0.3, 0.8], WAVEFORM_BAR_COUNT);
      expect(fromMany).toHaveLength(WAVEFORM_BAR_COUNT);
      expect(fromMany.every((v) => v >= 0.1 && v <= 1.0)).toBe(true);

      const fallback = resampleWaveform([], WAVEFORM_BAR_COUNT);
      expect(fallback).toHaveLength(WAVEFORM_BAR_COUNT);
      expect(fallback.every((v) => v >= 0.1 && v <= 1.0)).toBe(true);
    });

    it('formatea duraciones en formato m:ss hasta el tope de 15s', () => {
      expect(MAX_CAPSULE_DURATION_SEC).toBe(15);
      expect(formatAudioDuration(0)).toBe('0:00');
      expect(formatAudioDuration(12_300)).toBe('0:12');
      expect(formatAudioDuration(19_000)).toBe('0:15');
    });
  });

  describe('permisos, grabación y reproducción', () => {
    it('solicita permiso de micrófono de forma defensiva cuando aún no está concedido', async () => {
      (getRecordingPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
      (requestRecordingPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: false });

      await expect(requestMicrophonePermission()).resolves.toEqual({ granted: false, canAskAgain: false });
    });

    it('lanza MicrophonePermissionError si el permiso es denegado al iniciar grabación', async () => {
      (getRecordingPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: false });
      const nativeAudio = AudioModule;

      await expect(startRecording()).rejects.toBeInstanceOf(MicrophonePermissionError);
      expect(nativeAudio.AudioRecorder).not.toHaveBeenCalled();
    });

    it('graba en .m4a, mueve el archivo al directorio persistente y entrega 28 muestras normalizadas', async () => {
      const recording = await startRecording();

      expect(setAudioModeAsync).toHaveBeenCalledWith(
        expect.objectContaining({ allowsRecording: true, playsInSilentMode: true }),
      );
      expect(mockPrepare).toHaveBeenCalled();
      expect(mockRecord).toHaveBeenCalledWith({ forDuration: 15 });

      const result = await stopRecording(recording);

      expect(mockStop).toHaveBeenCalled();
      expect(FileSystem.makeDirectoryAsync).toHaveBeenCalledWith('file:///docs/audio/', { intermediates: true });
      expect(FileSystem.moveAsync).toHaveBeenCalledWith({
        from: 'file:///cache/recording.m4a',
        to: result.uri,
      });
      expect(result.uri).toMatch(/^file:\/\/\/docs\/audio\/capsule-.*\.m4a$/);
      expect(result.durationMs).toBe(4200);
      expect(result.meteringSamples).toHaveLength(WAVEFORM_BAR_COUNT);
      expect(result.meteringSamples.every((v) => v >= 0.1 && v <= 1.0)).toBe(true);
    });

    it('reproduce en altavoz principal, notifica progreso (0..1) y finalización', async () => {
      const onProgress = jest.fn();
      const onFinish = jest.fn();

      const player = await playAudioCapsule('file:///docs/audio/capsule-1.m4a', onProgress, onFinish);

      expect(setAudioModeAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          allowsRecording: false,
          playsInSilentMode: true,
          shouldRouteThroughEarpiece: false,
        }),
      );
      expect(createAudioPlayer).toHaveBeenCalledWith('file:///docs/audio/capsule-1.m4a', { updateInterval: 60 });
      expect(mockPlay).toHaveBeenCalled();

      statusCallback?.({ currentTime: 6, duration: 12, didJustFinish: false });
      expect(onProgress).toHaveBeenCalledWith(0.5);

      statusCallback?.({ currentTime: 12, duration: 12, didJustFinish: true });
      expect(onProgress).toHaveBeenCalledWith(1);
      expect(onFinish).toHaveBeenCalledTimes(1);

      releaseAudioPlayback(player);
      expect(mockRemoveListener).toHaveBeenCalled();
      expect(mockPause).toHaveBeenCalled();
      expect(mockRemovePlayer).toHaveBeenCalled();
    });
  });
});
