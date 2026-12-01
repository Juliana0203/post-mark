import type { StampWeather } from '../types/stamp';

const WEATHER_TIMEOUT_MS = 4000;

export interface WeatherMeta {
  /** Descripción corta en español para el matasellos. */
  label: string;
  /** Símbolo minimalista monocromático compatible con tinta de sello. */
  symbol: string;
}

interface OpenMeteoResponse {
  current_weather?: {
    temperature?: unknown;
    weathercode?: unknown;
  };
}

/**
 * Mapea un código WMO de Open-Meteo a su descripción corta en español y símbolo minimalista.
 * Referencia: https://open-meteo.com/en/docs#weathervariables
 */
export function mapWeatherCode(code: number): WeatherMeta {
  if (code === 0) return { label: 'Despejado', symbol: '☼' };
  if (code === 1) return { label: 'Soleado', symbol: '☼' };
  if (code === 2 || code === 3) return { label: 'Nublado', symbol: '☁\uFE0E' };
  if (code === 45 || code === 48) return { label: 'Niebla', symbol: '≡' };
  if ((code >= 51 && code <= 57)) return { label: 'Llovizna', symbol: '☂\uFE0E' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Lluvia', symbol: '☂\uFE0E' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Nieve', symbol: '❄\uFE0E' };
  if (code === 95 || code === 96 || code === 99) return { label: 'Tormenta', symbol: '⚡\uFE0E' };
  return { label: 'Variable', symbol: '·' };
}

/** Formato compacto para el matasellos: `19°C · DESPEJADO`. */
export function formatWeatherPostmark(weather: StampWeather): string {
  return `${weather.temp}°C · ${weather.label.toUpperCase()}`;
}

/** Formato con símbolo minimalista para el dorso de la postal: `☼ 19°C · DESPEJADO`. */
export function formatWeatherTag(weather: StampWeather): string {
  const { symbol } = mapWeatherCode(weather.code);
  return `${symbol} ${formatWeatherPostmark(weather)}`;
}

/**
 * Consulta el clima actual en Open-Meteo (sin API key) para las coordenadas dadas.
 * Nunca lanza: si no hay red, vence el tiempo de espera o la respuesta es inválida devuelve `null`.
 */
export async function fetchCurrentWeather(lat: number, lon: number): Promise<StampWeather | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), WEATHER_TIMEOUT_MS) : null;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) return null;

    const data = (await response.json()) as OpenMeteoResponse;
    const current = data?.current_weather;
    if (
      !current ||
      typeof current.temperature !== 'number' ||
      !Number.isFinite(current.temperature) ||
      typeof current.weathercode !== 'number' ||
      !Number.isFinite(current.weathercode)
    ) {
      return null;
    }

    const code = Math.trunc(current.weathercode);
    const rounded = Math.round(current.temperature);
    const temp = Object.is(rounded, -0) ? 0 : rounded;
    const { label } = mapWeatherCode(code);
    return { temp, label, code };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
