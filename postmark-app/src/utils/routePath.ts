import type { StampItem } from '../types/stamp';
import { hasRealCoordinates } from './coordinateFormatter';

/** Duración entre paradas consecutivas durante el tour guiado del mapa (2.5 s). */
export const TOUR_STEP_MS = 2500;

/** Patrón punteado clásico para la línea de ruta cronológica. */
export const ROUTE_DASH_PATTERN = [8, 6];

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

function parseTimestamp(value: string): number {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Filtra las estampillas con coordenadas reales y las ordena cronológicamente
 * por fecha de creación ascendente (primera parada -> última parada).
 */
export function sortStampsChronologically(stamps: StampItem[]): StampItem[] {
  return stamps
    .filter((s) => hasRealCoordinates(s.location.latitude, s.location.longitude))
    .sort((a, b) => {
      const diff = parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp);
      if (diff !== 0) return diff;
      const cmp = a.timestamp.localeCompare(b.timestamp);
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
}

/** Construye la secuencia de coordenadas consecutivas para `<Polyline>`. */
export function buildRouteCoordinates(orderedStamps: StampItem[]): RouteCoordinate[] {
  return orderedStamps.map((s) => ({
    latitude: s.location.latitude,
    longitude: s.location.longitude,
  }));
}
