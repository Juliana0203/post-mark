import type { StampItem } from '../../types/stamp';
import { NoGeocodeResultsError, reverseGeocodeStrict } from '../locationService';
import { onGeocodingUpdated, processGeocodingQueue } from '../offlineQueueService';
import { getAllStamps, updateStamp } from '../storageService';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()) },
}));

jest.mock('../locationService', () => {
  class MockNoGeocodeResultsError extends Error {
    constructor() {
      super('Sin resultados de geocodificación');
      this.name = 'NoGeocodeResultsError';
    }
  }
  return {
    NoGeocodeResultsError: MockNoGeocodeResultsError,
    reverseGeocodeStrict: jest.fn(),
  };
});

jest.mock('../storageService', () => ({
  getAllStamps: jest.fn(),
  updateStamp: jest.fn(() => Promise.resolve()),
}));

function makePending(id: string, latitude: number, longitude: number): StampItem {
  return {
    id,
    timestamp: '2026-10-05T12:00:00.000Z',
    imageUri: `file:///stamps/${id}.jpg`,
    isFavorite: false,
    needsGeocoding: true,
    location: { latitude, longitude, city: 'Ubicación Desconocida', country: 'Ubicación Desconocida' },
  };
}

describe('offlineQueueService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('limpia NoGeocodeResultsError sin bloquear los sellos posteriores y notifica listeners', async () => {
    const ocean = makePending('ocean', 0.1, -140.5);
    const paris = makePending('paris', 48.8566, 2.3522);
    (getAllStamps as jest.Mock).mockResolvedValue([ocean, paris]);
    (reverseGeocodeStrict as jest.Mock)
      .mockRejectedValueOnce(new NoGeocodeResultsError())
      .mockResolvedValueOnce({
        placeName: 'Torre Eiffel',
        city: 'París',
        country: 'Francia',
        isoCountryCode: 'FR',
      });

    const listener = jest.fn();
    const off = onGeocodingUpdated(listener);

    const updated = await processGeocodingQueue();
    off();

    expect(updated).toBe(1);
    expect(updateStamp).toHaveBeenCalledWith('ocean', { needsGeocoding: false });
    expect(updateStamp).toHaveBeenCalledWith('paris', {
      location: expect.objectContaining({ city: 'París', country: 'Francia', isoCountryCode: 'FR' }),
      needsGeocoding: false,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('se detiene ante error de red transitorio sin limpiar needsGeocoding', async () => {
    const s1 = makePending('s1', 4.71, -74.07);
    const s2 = makePending('s2', 6.24, -75.58);
    (getAllStamps as jest.Mock).mockResolvedValue([s1, s2]);
    (reverseGeocodeStrict as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

    const updated = await processGeocodingQueue();

    expect(updated).toBe(0);
    expect(reverseGeocodeStrict).toHaveBeenCalledTimes(1);
    expect(updateStamp).not.toHaveBeenCalled();
  });

  it('limpia needsGeocoding si las coordenadas son (0, 0)', async () => {
    const empty = makePending('empty', 0, 0);
    (getAllStamps as jest.Mock).mockResolvedValue([empty]);

    const updated = await processGeocodingQueue();

    expect(updated).toBe(0);
    expect(reverseGeocodeStrict).not.toHaveBeenCalled();
    expect(updateStamp).toHaveBeenCalledWith('empty', { needsGeocoding: false });
  });
});
