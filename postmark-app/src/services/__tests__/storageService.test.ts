import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { deleteStamp, getAllStamps, saveStamp, updateStamp } from '../storageService';

const mockStore = new Map<string, string>();
const mockReleaseRendered = jest.fn();
const mockReleaseContext = jest.fn();
const mockSaveAsync = jest.fn();
const mockRenderAsync = jest.fn();
const mockResize = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
      return Promise.resolve();
    }),
  },
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(() => Promise.resolve()),
  copyAsync: jest.fn(() => Promise.resolve()),
  moveAsync: jest.fn(() => Promise.resolve()),
  deleteAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: jest.fn(() => ({
      resize: mockResize,
      renderAsync: mockRenderAsync,
      release: mockReleaseContext,
    })),
  },
}));

const sampleInput = {
  timestamp: '2026-10-05T12:00:00.000Z',
  imageUri: 'file:///cache/photo.PNG?v=123',
  isFavorite: false,
  location: {
    latitude: 4.711,
    longitude: -74.0721,
    city: 'Bogotá',
    country: 'Colombia',
    isoCountryCode: 'CO',
  },
};

describe('storageService', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    (FileSystem as { documentDirectory: string | null }).documentDirectory = 'file:///docs/';
    mockSaveAsync.mockResolvedValue({ uri: 'file:///cache/tmp_thumb.jpg' });
    mockRenderAsync.mockResolvedValue({ saveAsync: mockSaveAsync, release: mockReleaseRendered });
  });

  it('guarda una estampilla con extensión sanitizada y miniatura de 400px', async () => {
    const saved = await saveStamp(sampleInput);

    expect(saved.imageUri).toBe(`file:///docs/stamps/${saved.id}.png`);
    expect(saved.thumbnailUri).toBe(`file:///docs/stamps/${saved.id}_thumb.jpg`);
    expect(FileSystem.copyAsync).toHaveBeenCalledWith({
      from: sampleInput.imageUri,
      to: saved.imageUri,
    });
    expect(mockResize).toHaveBeenCalledWith({ width: 400 });
    expect(mockReleaseRendered).toHaveBeenCalled();
    expect(mockReleaseContext).toHaveBeenCalled();

    const all = await getAllStamps();
    expect(all).toEqual([saved]);
  });

  it('filtra registros corruptos al leer de AsyncStorage', async () => {
    mockStore.set(
      '@postmark_stamps',
      JSON.stringify([
        { id: 'broken-no-location' },
        {
          id: 'valid-1',
          timestamp: '2026-10-05T12:00:00.000Z',
          imageUri: 'file:///docs/stamps/valid-1.jpg',
          isFavorite: true,
          weather: { temp: 19, label: 'Despejado', code: 0 },
          location: { latitude: 40.4, longitude: -3.7, city: 'Madrid', country: 'España' },
        },
        {
          id: 'bad-style',
          timestamp: '2026-10-05T12:00:00.000Z',
          imageUri: 'file:///docs/stamps/bad.jpg',
          isFavorite: false,
          postmarkStyle: 'invalid-style',
          location: { latitude: 40.4, longitude: -3.7, city: 'Madrid', country: 'España' },
        },
        {
          id: 'bad-weather',
          timestamp: '2026-10-05T12:00:00.000Z',
          imageUri: 'file:///docs/stamps/bad-w.jpg',
          isFavorite: false,
          weather: { temp: 'warm', label: 'Soleado', code: 1 },
          location: { latitude: 40.4, longitude: -3.7, city: 'Madrid', country: 'España' },
        },
      ]),
    );

    const all = await getAllStamps();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe('valid-1');
    expect(all[0].weather).toEqual({ temp: 19, label: 'Despejado', code: 0 });
  });

  it('hace rollback de imagen y miniatura si falla AsyncStorage.setItem', async () => {
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('Disk full'));

    await expect(saveStamp(sampleInput)).rejects.toThrow('Disk full');
    expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(2);
  });

  it('lanza error controlado si documentDirectory es null', async () => {
    (FileSystem as { documentDirectory: string | null }).documentDirectory = null;
    await expect(saveStamp(sampleInput)).rejects.toThrow('directorio de documentos');
  });

  it('actualiza y elimina estampilla borrando imagen, miniatura y cápsula de audio', async () => {
    const saved = await saveStamp({
      ...sampleInput,
      audioUri: 'file:///docs/audio/capsule-1.m4a',
      audioDurationMs: 8500,
      waveformSamples: [0.2, 0.6, 0.9],
    });
    await updateStamp(saved.id, { isFavorite: true, note: 'Recuerdo' });

    const [updated] = await getAllStamps();
    expect(updated.isFavorite).toBe(true);
    expect(updated.note).toBe('Recuerdo');
    expect(updated.audioUri).toBe('file:///docs/audio/capsule-1.m4a');
    expect(updated.waveformSamples).toEqual([0.2, 0.6, 0.9]);

    await deleteStamp(saved.id);
    expect(await getAllStamps()).toEqual([]);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(saved.imageUri, { idempotent: true });
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(saved.thumbnailUri, { idempotent: true });
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///docs/audio/capsule-1.m4a', { idempotent: true });
  });
});
