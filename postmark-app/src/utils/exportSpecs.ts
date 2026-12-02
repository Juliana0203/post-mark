import { hashString, seededRandom } from './seededRandom';

export type ExportFormat = 'stamp' | 'social' | 'print';
export type StampExportBackground = 'transparent' | 'cream';

export interface LogicalSize {
  width: number;
  height: number;
}

/** Factor de resolución 3× para bordes dentados y tipografía manuscrita nítidos (~300 DPI). */
export const EXPORT_PIXEL_RATIO = 3;

/** Plantilla A (Solo Estampilla): 320×400 pt -> 960×1200 px a 3×. */
export const STAMP_EXPORT_SIZE: LogicalSize = { width: 320, height: 400 };

/** Plantilla B (Redes / WhatsApp vertical 9:16): 360×640 pt -> 1080×1920 px exactos a 3×. */
export const SOCIAL_EXPORT_SIZE: LogicalSize = { width: 360, height: 640 };

/** Plantilla C (Postal física 6×4 pulgadas / 15×10 cm, 3:2): 600×400 pt -> 1800×1200 px (300 DPI reales). */
export const PRINT_EXPORT_SIZE: LogicalSize = { width: 600, height: 400 };

/** Margen de sangrado (bleed) en puntos lógicos (12 pt × 3 = 36 px ≈ 3 mm estándar de imprenta). */
export const PRINT_BLEED_PT = 12;

export function computeExportOutputPixels(
  size: LogicalSize,
  pixelRatio = EXPORT_PIXEL_RATIO,
): { width: number; height: number } {
  return {
    width: Math.round(size.width * pixelRatio),
    height: Math.round(size.height * pixelRatio),
  };
}

export function computePrintDpi(pixelWidth: number, widthInches = 6): number {
  if (!Number.isFinite(pixelWidth) || !Number.isFinite(widthInches) || widthInches <= 0) return 0;
  return Math.round(pixelWidth / widthInches);
}

/**
 * Genera una matriz cuadrada determinista estilo código QR/archivo (con 3 marcadores de esquina)
 * a partir de las coordenadas y metadatos de la postal para imprimir en el reverso HD.
 */
export function buildArchivalMatrix(seed: string, gridSize = 11): boolean[][] {
  const n = Math.max(7, gridSize);
  const rnd = seededRandom(hashString(`qr:${seed}`));
  const matrix: boolean[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const isBorder = r === 0 || r === 2 || c === 0 || c === 2;
        const isCenter = r === 1 && c === 1;
        matrix[row0 + r][col0 + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 3);
  placeFinder(n - 3, 0);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inTopLeft = r < 4 && c < 4;
      const inTopRight = r < 4 && c >= n - 4;
      const inBottomLeft = r >= n - 4 && c < 4;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      matrix[r][c] = rnd() > 0.46;
    }
  }

  return matrix;
}
