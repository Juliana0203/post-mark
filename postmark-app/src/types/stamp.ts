export type PostmarkStyle = 'classic' | 'customs' | 'airmail';

export interface StampLocation {
  latitude: number;
  longitude: number;
  altitude?: number | null;
  placeName?: string | null;
  city: string;
  country: string;
  isoCountryCode?: string | null;
}

export interface StampWeather {
  /** Temperatura redondeada en °C. */
  temp: number;
  /** Descripción corta en español (ej. Despejado, Nublado, Lluvia). */
  label: string;
  /** Código WMO de Open-Meteo. */
  code: number;
}

export interface StampItem {
  id: string;
  timestamp: string; // ISO String
  imageUri: string;
  /** Miniatura ligera (≤400 px) para listados del pasaporte y pines del mapa. */
  thumbnailUri?: string;
  location: StampLocation;
  isFavorite: boolean;
  /** Nota de viaje escrita en el dorso de la postal. */
  note?: string;
  /** true si la geocodificación inversa falló (sin red): solo hay coordenadas hasta recuperar la señal. */
  needsGeocoding?: boolean;
  /** Estilo del matasellos elegido para el dorso (por defecto 'classic'). */
  postmarkStyle?: PostmarkStyle;
  /** Clima en tiempo real capturado al momento de tomar la foto. */
  weather?: StampWeather;
  /** URI local persistente (.m4a) de la cápsula de voz o sonido ambiental. */
  audioUri?: string;
  /** Duración en milisegundos de la cápsula de audio (máx. 15 s). */
  audioDurationMs?: number;
  /** Muestras normalizadas (0.1..1.0) para renderizar la onda sonora impresa en tinta. */
  waveformSamples?: number[];
}

/** Campos actualizables de una estampilla ya guardada. */
export type StampPatch = Partial<
  Pick<
    StampItem,
    'note' | 'isFavorite' | 'postmarkStyle' | 'location' | 'needsGeocoding' | 'weather' | 'audioUri' | 'audioDurationMs' | 'waveformSamples'
  >
>;

/** Estampilla persistida o borrador en vista previa (aún sin `id`). */
export type DraftStamp = Omit<StampItem, 'id'> & { id?: string };

/** Captura recién tomada antes de ser coleccionada. */
export type PendingCapture = Omit<StampItem, 'id' | 'isFavorite'>;
