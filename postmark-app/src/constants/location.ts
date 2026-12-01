import type { StampLocation } from '../types/stamp';

export const UNKNOWN_LOCATION = 'Ubicación Desconocida';

export const EMPTY_LOCATION: StampLocation = {
  latitude: 0,
  longitude: 0,
  altitude: null,
  placeName: null,
  city: UNKNOWN_LOCATION,
  country: UNKNOWN_LOCATION,
  isoCountryCode: null,
};
