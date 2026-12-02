import {
  buildArchivalMatrix,
  computeExportOutputPixels,
  computePrintDpi,
  EXPORT_PIXEL_RATIO,
  PRINT_BLEED_PT,
  PRINT_EXPORT_SIZE,
  SOCIAL_EXPORT_SIZE,
  STAMP_EXPORT_SIZE,
} from '../exportSpecs';

describe('exportSpecs', () => {
  it('usa pixelRatio 3 por defecto para exportación nítida HD', () => {
    expect(EXPORT_PIXEL_RATIO).toBe(3);
  });

  it('produce exactamente 1080×1920 px para la plantilla social vertical', () => {
    expect(computeExportOutputPixels(SOCIAL_EXPORT_SIZE)).toEqual({ width: 1080, height: 1920 });
  });

  it('produce 1800×1200 px (300 DPI reales en 6×4 pulgadas) con sangrado de imprenta', () => {
    const px = computeExportOutputPixels(PRINT_EXPORT_SIZE);
    expect(px).toEqual({ width: 1800, height: 1200 });
    expect(px.width / px.height).toBeCloseTo(1.5, 5);
    expect(computePrintDpi(px.width, 6)).toBe(300);
    expect(computePrintDpi(px.height, 4)).toBe(300);
    expect(PRINT_BLEED_PT).toBeGreaterThanOrEqual(10);
  });

  it('produce 960×1200 px para la estampilla individual', () => {
    expect(computeExportOutputPixels(STAMP_EXPORT_SIZE)).toEqual({ width: 960, height: 1200 });
  });

  it('genera una matriz de archivo determinista con 3 marcadores de esquina', () => {
    const a = buildArchivalMatrix('bogota|4.711,-74.0721', 11);
    const b = buildArchivalMatrix('bogota|4.711,-74.0721', 11);

    expect(a).toEqual(b);
    expect(a).toHaveLength(11);
    expect(a[0]).toHaveLength(11);
    // Centro de los 3 marcadores estilo QR
    expect(a[1][1]).toBe(true);
    expect(a[1][9]).toBe(true);
    expect(a[9][1]).toBe(true);
  });
});
