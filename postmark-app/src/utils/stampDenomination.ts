import { hashString } from './seededRandom';

const EURO_RATES = ['€ 0.85', '€ 1.20', '€ 1.75'];
const USD_RATES = ['$ 0.73', '$ 1.50', '$ 1.65'];

const RATES_BY_ISO: Record<string, readonly string[]> = {
  // Zona Euro
  AT: EURO_RATES,
  BE: EURO_RATES,
  CY: EURO_RATES,
  DE: EURO_RATES,
  EE: EURO_RATES,
  ES: EURO_RATES,
  FI: EURO_RATES,
  FR: EURO_RATES,
  GR: EURO_RATES,
  HR: EURO_RATES,
  IE: EURO_RATES,
  IT: EURO_RATES,
  LT: EURO_RATES,
  LU: EURO_RATES,
  LV: EURO_RATES,
  MT: EURO_RATES,
  NL: EURO_RATES,
  PT: EURO_RATES,
  SI: EURO_RATES,
  SK: EURO_RATES,

  // América
  US: USD_RATES,
  EC: USD_RATES,
  PA: USD_RATES,
  SV: USD_RATES,
  CO: ['$ 2.500', '$ 4.200', '$ 5.000'],
  MX: ['$ 15', '$ 22', '$ 30'],
  AR: ['$ 500', '$ 850', '$ 1.200'],
  BR: ['R$ 2,50', 'R$ 4,00', 'R$ 5,50'],
  CL: ['$ 600', '$ 850', '$ 1.100'],
  PE: ['S/ 4.50', 'S/ 6.00', 'S/ 8.50'],
  UY: ['$U 45', '$U 75', '$U 110'],
  CA: ['C$ 1.15', 'C$ 1.40', 'C$ 2.71'],

  // Europa no euro
  GB: ['£ 0.85', '£ 1.35', '£ 2.20'],
  CH: ['CHF 1.20', 'CHF 1.90', 'CHF 2.50'],
  SE: ['18 kr', '22 kr', '36 kr'],
  NO: ['23 kr', '29 kr', '42 kr'],
  DK: ['25 kr', '35 kr', '50 kr'],
  PL: ['4,90 zł', '6,80 zł', '10 zł'],
  TR: ['₺ 25', '₺ 40', '₺ 60'],

  // Asia y Oceanía
  JP: ['¥ 85', '¥ 110', '¥ 140'],
  KR: ['₩ 430', '₩ 520', '₩ 790'],
  CN: ['¥ 1.20', '¥ 2.40', '¥ 4.50'],
  IN: ['₹ 5', '₹ 15', '₹ 25'],
  TH: ['฿ 15', '฿ 25', '฿ 35'],
  SG: ['S$ 0.52', 'S$ 0.80', 'S$ 1.55'],
  AU: ['A$ 1.50', 'A$ 2.75', 'A$ 3.60'],
  NZ: ['NZ$ 2.00', 'NZ$ 3.30', 'NZ$ 4.30'],
  AE: ['AED 3', 'AED 5', 'AED 9'],
};

const FALLBACK_RATES = ['POST 1ª', 'AIR 100', '★ 50'];

/** Devuelve una tarifa postal coherente con la moneda del país ISO, determinista según `seed`. */
export function getStampDenomination(isoCountryCode: string | null | undefined, seed: string): string {
  const iso = isoCountryCode?.trim().toUpperCase();
  const list = (iso && RATES_BY_ISO[iso]) || FALLBACK_RATES;
  return list[hashString(seed) % list.length];
}
