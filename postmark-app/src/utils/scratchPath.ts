export interface ScratchPoint {
  x: number;
  y: number;
}

/** Distancia mínima en píxeles entre puntos consecutivos para mantener trazos fluidos y livianos. */
export const SCRATCH_MIN_POINT_DIST = 4;

/** Intervalo mínimo entre vibraciones hápticas suaves al raspar (ms). */
export const SCRATCH_HAPTIC_INTERVAL_MS = 55;

/** Inicia un trazo SVG con un microsegmento para que incluso un toque simple deje marca circular. */
export function createStroke(x: number, y: number): string {
  const sx = x.toFixed(1);
  const sy = y.toFixed(1);
  const ex = (x + 0.1).toFixed(1);
  const ey = (y + 0.1).toFixed(1);
  return `M ${sx} ${sy} L ${ex} ${ey}`;
}

/** Agrega un nuevo punto al comando `d` de un trazo SVG existente. */
export function appendPointToStroke(stroke: string, x: number, y: number): string {
  return `${stroke} L ${x.toFixed(1)} ${y.toFixed(1)}`;
}

/** Evita saturar el SVG comprobando si el dedo avanzó al menos `minDist` píxeles. */
export function shouldAppendPoint(
  last: ScratchPoint | null,
  next: ScratchPoint,
  minDist = SCRATCH_MIN_POINT_DIST,
): boolean {
  if (!last) return true;
  return Math.hypot(next.x - last.x, next.y - last.y) >= minDist;
}

/** Calcula un ancho de pincel proporcional al área raspable (entre 20 y 34 px). */
export function computeBrushWidth(areaHeight: number): number {
  if (!Number.isFinite(areaHeight) || areaHeight <= 0) return 26;
  return Math.round(Math.max(20, Math.min(34, areaHeight * 0.2)));
}
