import {
  appendPointToStroke,
  computeBrushWidth,
  createStroke,
  SCRATCH_HAPTIC_INTERVAL_MS,
  SCRATCH_MIN_POINT_DIST,
  shouldAppendPoint,
} from '../scratchPath';

describe('scratchPath', () => {
  it('inicia un trazo SVG con microsegmento para marcar también toques puntuales', () => {
    expect(createStroke(10, 20.5)).toBe('M 10.0 20.5 L 10.1 20.6');
  });

  it('concatena nuevos puntos al comando d del trazo', () => {
    const start = createStroke(5, 5);
    expect(appendPointToStroke(start, 18.25, 9.75)).toBe('M 5.0 5.0 L 5.1 5.1 L 18.3 9.8');
  });

  it('filtra puntos demasiado cercanos según el umbral mínimo de distancia', () => {
    expect(SCRATCH_MIN_POINT_DIST).toBe(4);
    expect(SCRATCH_HAPTIC_INTERVAL_MS).toBeGreaterThanOrEqual(40);
    expect(shouldAppendPoint(null, { x: 0, y: 0 })).toBe(true);
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 12, y: 11 })).toBe(false);
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true);
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(true);
  });

  it('escala el grosor del pincel dentro del rango seguro [20, 34]', () => {
    expect(computeBrushWidth(60)).toBe(20);
    expect(computeBrushWidth(130)).toBe(26);
    expect(computeBrushWidth(300)).toBe(34);
    expect(computeBrushWidth(0)).toBe(26);
  });
});
