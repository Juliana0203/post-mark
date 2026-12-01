import {
  fetchCurrentWeather,
  formatWeatherPostmark,
  formatWeatherTag,
  mapWeatherCode,
} from '../weatherService';

describe('weatherService', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('mapWeatherCode y formateo', () => {
    it('mapea códigos WMO comunes a etiquetas en español y símbolos minimalistas', () => {
      expect(mapWeatherCode(0)).toEqual({ label: 'Despejado', symbol: '☼' });
      expect(mapWeatherCode(1)).toEqual({ label: 'Soleado', symbol: '☼' });
      expect(mapWeatherCode(2).label).toBe('Nublado');
      expect(mapWeatherCode(3).label).toBe('Nublado');
      expect(mapWeatherCode(45).label).toBe('Niebla');
      expect(mapWeatherCode(53).label).toBe('Llovizna');
      expect(mapWeatherCode(61).label).toBe('Lluvia');
      expect(mapWeatherCode(80).label).toBe('Lluvia');
      expect(mapWeatherCode(73).label).toBe('Nieve');
      expect(mapWeatherCode(95).label).toBe('Tormenta');
      expect(mapWeatherCode(999).label).toBe('Variable');
    });

    it('formatea el dato climático en mayúsculas para el matasellos y el dorso', () => {
      const weather = { temp: 19, label: 'Despejado', code: 0 };
      expect(formatWeatherPostmark(weather)).toBe('19°C · DESPEJADO');
      expect(formatWeatherTag(weather)).toBe('☼ 19°C · DESPEJADO');
    });
  });

  describe('fetchCurrentWeather', () => {
    it('consulta Open-Meteo y redondea la temperatura en °C', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          current_weather: {
            temperature: 18.7,
            weathercode: 0,
          },
        }),
      });
      globalThis.fetch = mockFetch as unknown as typeof fetch;

      const result = await fetchCurrentWeather(4.711, -74.0721);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.open-meteo.com/v1/forecast?latitude=4.711&longitude=-74.0721&current_weather=true',
        expect.any(Object),
      );
      expect(result).toEqual({ temp: 19, label: 'Despejado', code: 0 });
    });

    it('normaliza -0 a 0 al redondear temperaturas negativas cercanas a cero', async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ current_weather: { temperature: -0.2, weathercode: 71 } }),
      }) as unknown as typeof fetch;

      const result = await fetchCurrentWeather(64.1466, -21.9426);
      expect(result).toEqual({ temp: 0, label: 'Nieve', code: 71 });
      expect(Object.is(result?.temp, -0)).toBe(false);
    });

    it('devuelve null silenciosamente cuando no hay red (offline)', async () => {
      globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as unknown as typeof fetch;
      await expect(fetchCurrentWeather(4.711, -74.0721)).resolves.toBeNull();
    });

    it('devuelve null cuando la respuesta HTTP falla o el payload es inválido', async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 }) as unknown as typeof fetch;
      await expect(fetchCurrentWeather(4.711, -74.0721)).resolves.toBeNull();

      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ current_weather: { temperature: '19', weathercode: null } }),
      }) as unknown as typeof fetch;
      await expect(fetchCurrentWeather(4.711, -74.0721)).resolves.toBeNull();
    });

    it('devuelve null sin llamar a fetch si las coordenadas no son finitas', async () => {
      const mockFetch = jest.fn();
      globalThis.fetch = mockFetch as unknown as typeof fetch;

      await expect(fetchCurrentWeather(Number.NaN, -74.07)).resolves.toBeNull();
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
