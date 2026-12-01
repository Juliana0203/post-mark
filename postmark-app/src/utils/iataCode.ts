import { UNKNOWN_LOCATION } from '../constants/location';

const KNOWN_CITY_IATA: Record<string, string> = {
  BOGOTA: 'BOG',
  MEDELLIN: 'MDE',
  CARTAGENA: 'CTG',
  CALI: 'CLO',
  'NEW YORK': 'NYC',
  'NUEVA YORK': 'NYC',
  'LOS ANGELES': 'LAX',
  'SAN FRANCISCO': 'SFO',
  CHICAGO: 'CHI',
  MIAMI: 'MIA',
  LONDON: 'LON',
  LONDRES: 'LON',
  PARIS: 'PAR',
  MADRID: 'MAD',
  BARCELONA: 'BCN',
  SEVILLA: 'SVQ',
  ROMA: 'ROM',
  ROME: 'ROM',
  MILAN: 'MIL',
  MILANO: 'MIL',
  VENECIA: 'VCE',
  VENICE: 'VCE',
  LISBOA: 'LIS',
  LISBON: 'LIS',
  BERLIN: 'BER',
  AMSTERDAM: 'AMS',
  TOKYO: 'TYO',
  TOKIO: 'TYO',
  OSAKA: 'OSA',
  KYOTO: 'UKY',
  SEOUL: 'SEL',
  SEUL: 'SEL',
  'CIUDAD DE MEXICO': 'MEX',
  'MEXICO CITY': 'MEX',
  'BUENOS AIRES': 'BUE',
  SANTIAGO: 'SCL',
  LIMA: 'LIM',
  QUITO: 'UIO',
  'RIO DE JANEIRO': 'RIO',
  'SAO PAULO': 'SAO',
  TORONTO: 'YTO',
  MONTREAL: 'YMQ',
  SYDNEY: 'SYD',
  SIDNEY: 'SYD',
  DUBAI: 'DXB',
  ESTAMBUL: 'IST',
  ISTANBUL: 'IST',
  ATENAS: 'ATH',
  ATHENS: 'ATH',
  PRAGA: 'PRG',
  PRAGUE: 'PRG',
  VIENA: 'VIE',
  VIENNA: 'VIE',
  ZURICH: 'ZRH',
  BANGKOK: 'BKK',
  SINGAPORE: 'SIN',
  SINGAPUR: 'SIN',
};

const normalizeCity = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z ]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

const UNKNOWN_NORMALIZED = normalizeCity(UNKNOWN_LOCATION);

/** Código IATA: usa tabla de ciudades conocidas, 'INT' si la ubicación es desconocida, o deriva 3 letras. */
export function fakeIataCode(city: string): string {
  const clean = normalizeCity(city);
  if (!clean || clean === UNKNOWN_NORMALIZED) return 'INT';
  if (KNOWN_CITY_IATA[clean]) return KNOWN_CITY_IATA[clean];
  const words = clean.split(' ').filter(Boolean);
  if (words.length >= 3) return words.slice(0, 3).map((w) => w[0]).join('');
  const letters = words.join('');
  return letters.padEnd(3, 'X').slice(0, 3);
}
