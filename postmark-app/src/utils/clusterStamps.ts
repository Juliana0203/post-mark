import type { StampItem } from '../types/stamp';

export interface StampCluster {
  /** Estable mientras los miembros no cambien. */
  key: string;
  latitude: number;
  longitude: number;
  stamps: StampItem[];
}

/** Por debajo de este zoom (grados visibles) ya no se agrupa: se muestran los sellos sueltos. */
export const MIN_CLUSTER_DELTA = 0.002;
/** Fracción del ancho visible dentro de la cual dos sellos se agrupan (~ tamaño de un pin en pantalla). */
const CLUSTER_FRACTION = 0.1;
const DEG_TO_RAD = Math.PI / 180;

/** Distancia equirectangular ajustada por cos(lat) para evitar distorsión en latitudes altas. */
function angularDistance(latA: number, lonA: number, latB: number, lonB: number): number {
  const cosLat = Math.cos(((latA + latB) * 0.5) * DEG_TO_RAD);
  return Math.hypot(latA - latB, (lonA - lonB) * cosLat);
}

/** Agrupación voraz por cercanía ajustada por latitud, proporcional al zoom actual. */
export function clusterStamps(stamps: StampItem[], longitudeDelta: number): StampCluster[] {
  if (longitudeDelta <= MIN_CLUSTER_DELTA) {
    return stamps.map((s) => ({
      key: s.id,
      latitude: s.location.latitude,
      longitude: s.location.longitude,
      stamps: [s],
    }));
  }
  const threshold = longitudeDelta * CLUSTER_FRACTION;
  const groups: { lat: number; lon: number; stamps: StampItem[] }[] = [];
  for (const stamp of stamps) {
    const { latitude, longitude } = stamp.location;
    const group = groups.find((g) => angularDistance(g.lat, g.lon, latitude, longitude) <= threshold);
    if (group) {
      group.stamps.push(stamp);
      const n = group.stamps.length;
      group.lat += (latitude - group.lat) / n;
      group.lon += (longitude - group.lon) / n;
    } else {
      groups.push({ lat: latitude, lon: longitude, stamps: [stamp] });
    }
  }
  return groups.map((g) => ({
    key: g.stamps.length === 1 ? g.stamps[0].id : `c:${g.stamps.map((s) => s.id).sort().join('|')}`,
    latitude: g.lat,
    longitude: g.lon,
    stamps: g.stamps,
  }));
}
