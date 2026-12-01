import type { StampItem } from '../../types/stamp';
import {
  buildRouteCoordinates,
  ROUTE_DASH_PATTERN,
  sortStampsChronologically,
  TOUR_STEP_MS,
} from '../routePath';

function makeStamp(id: string, timestamp: string, lat: number, lon: number): StampItem {
  return {
    id,
    timestamp,
    imageUri: `file:///stamps/${id}.jpg`,
    isFavorite: false,
    location: {
      latitude: lat,
      longitude: lon,
      city: `Ciudad ${id}`,
      country: 'Colombia',
    },
  };
}

describe('routePath', () => {
  it('mantiene constantes de paso de 2.5s y patrón punteado [8, 6]', () => {
    expect(TOUR_STEP_MS).toBe(2500);
    expect(ROUTE_DASH_PATTERN).toEqual([8, 6]);
  });

  it('ordena estampillas por fecha de creación ascendente y excluye coordenadas vacías (0, 0)', () => {
    const newest = makeStamp('c', '2026-10-10T18:00:00.000Z', 48.8566, 2.3522);
    const oldest = makeStamp('a', '2026-10-01T09:00:00.000Z', 4.711, -74.0721);
    const middle = makeStamp('b', '2026-10-05T14:30:00.000Z', 40.4168, -3.7038);
    const noCoords = makeStamp('z', '2026-10-02T12:00:00.000Z', 0, 0);

    const ordered = sortStampsChronologically([newest, noCoords, middle, oldest]);

    expect(ordered.map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });

  it('desempata de forma determinista por id cuando dos estampillas tienen la misma fecha', () => {
    const second = makeStamp('s2', '2026-10-05T14:30:00.000Z', 40.4168, -3.7038);
    const first = makeStamp('s1', '2026-10-05T14:30:00.000Z', 4.711, -74.0721);

    const ordered = sortStampsChronologically([second, first]);
    expect(ordered.map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('construye la lista de coordenadas consecutivas para Polyline', () => {
    const ordered = [
      makeStamp('a', '2026-10-01T09:00:00.000Z', 4.711, -74.0721),
      makeStamp('b', '2026-10-05T14:30:00.000Z', 40.4168, -3.7038),
    ];

    expect(buildRouteCoordinates(ordered)).toEqual([
      { latitude: 4.711, longitude: -74.0721 },
      { latitude: 40.4168, longitude: -3.7038 },
    ]);
  });
});
