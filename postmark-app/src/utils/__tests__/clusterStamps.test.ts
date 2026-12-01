import type { StampItem } from '../../types/stamp';
import { clusterStamps, MIN_CLUSTER_DELTA } from '../clusterStamps';

function makeStamp(id: string, latitude: number, longitude: number): StampItem {
  return {
    id,
    timestamp: '2026-10-05T12:00:00.000Z',
    imageUri: `file:///stamps/${id}.jpg`,
    isFavorite: false,
    location: { latitude, longitude, city: 'Test', country: 'Test' },
  };
}

describe('clusterStamps', () => {
  it('no agrupa cuando longitudeDelta <= MIN_CLUSTER_DELTA', () => {
    const stamps = [makeStamp('a', 4.6, -74.08), makeStamp('b', 4.6001, -74.0801)];
    const clusters = clusterStamps(stamps, MIN_CLUSTER_DELTA);
    expect(clusters).toHaveLength(2);
    expect(clusters.map((c) => c.key)).toEqual(['a', 'b']);
  });

  it('agrupa sellos cercanos y mantiene clave estable independiente del orden', () => {
    const a = makeStamp('z', 4.6, -74.08);
    const b = makeStamp('a', 4.605, -74.085);
    const far = makeStamp('far', 6.24, -75.58);

    const c1 = clusterStamps([a, b, far], 1.0);
    const c2 = clusterStamps([b, a, far], 1.0);

    expect(c1).toHaveLength(2);
    expect(c1[0].stamps).toHaveLength(2);
    expect(c1[0].key).toBe('c:a|z');
    expect(c2[0].key).toBe('c:a|z');
    expect(c1[1].key).toBe('far');
  });

  it('ajusta la distancia longitudinal con cos(lat) en latitudes altas', () => {
    // A 60° N, cos(60°) = 0.5: 0.15° de longitud equivalen a 0.075° efectivos (< umbral 0.1).
    // En el Ecuador (0°), 0.15° de longitud superan el umbral 0.1 y no se agrupan.
    const highLat = [makeStamp('h1', 60, 10), makeStamp('h2', 60, 10.15)];
    const equator = [makeStamp('e1', 0, 10), makeStamp('e2', 0, 10.15)];

    expect(clusterStamps(highLat, 1.0)).toHaveLength(1);
    expect(clusterStamps(equator, 1.0)).toHaveLength(2);
  });
});
