import {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from 'react-native-reanimated';
import { MAX_TILT_X, MAX_TILT_Y, useDeviceTilt, type DeviceTilt } from './useDeviceTilt';

export const PARALLAX_IMAGE_SCALE = 1.12;
export const PARALLAX_MAX_OFFSET = 12;
export const PARALLAX_MAX_FRAME_TILT = 5;
export const PARALLAX_PERSPECTIVE = 800;

const PARALLAX_SPRING = { damping: 20, stiffness: 180, mass: 0.6 };

export interface ParallaxBounds {
  maxOffsetX: number;
  maxOffsetY: number;
}

/**
 * Calcula el desplazamiento máximo seguro (±12 px tope) para que la foto escalada
 * a 1.12× nunca deje bordes vacíos visibles dentro del contenedor `overflow: 'hidden'`.
 */
export function computeParallaxBounds(photoWidth: number, photoHeight: number): ParallaxBounds {
  const extraFactor = (PARALLAX_IMAGE_SCALE - 1) / 2;
  return {
    maxOffsetX: Math.min(PARALLAX_MAX_OFFSET, Math.max(0, photoWidth * extraFactor)),
    maxOffsetY: Math.min(PARALLAX_MAX_OFFSET, Math.max(0, photoHeight * extraFactor)),
  };
}

interface Options {
  /** Activa el sensor solo cuando la vista de detalle/previsualización está montada y visible. */
  active: boolean;
  photoWidth: number;
  photoHeight: number;
  /** Reutiliza una suscripción existente de `useDeviceTilt` para no duplicar listeners. */
  tilt?: DeviceTilt;
  /** Aplica inclinación 3D inversa sutil (≤ 5°, perspective 800) al marco exterior. */
  enableFrameTilt?: boolean;
}

/**
 * Profundidad Parallax 2.5D en el hilo nativo de UI (worklets Reanimated).
 * Mueve la fotografía interior (`scale: 1.12`, ±12 px) e inclina sutilmente el marco exterior.
 */
export function useStampParallax({
  active,
  photoWidth,
  photoHeight,
  tilt: externalTilt,
  enableFrameTilt = true,
}: Options) {
  const ownTilt = useDeviceTilt(active && !externalTilt);
  const tilt = externalTilt ?? ownTilt;
  const { tiltX, tiltY } = tilt;
  const { maxOffsetX, maxOffsetY } = computeParallaxBounds(photoWidth, photoHeight);

  const smoothOffsetX = useDerivedValue(() =>
    withSpring(
      interpolate(tiltY.value, [-MAX_TILT_Y, MAX_TILT_Y], [-maxOffsetX, maxOffsetX], Extrapolation.CLAMP),
      PARALLAX_SPRING,
    ),
  );

  const smoothOffsetY = useDerivedValue(() =>
    withSpring(
      interpolate(tiltX.value, [-MAX_TILT_X, MAX_TILT_X], [-maxOffsetY, maxOffsetY], Extrapolation.CLAMP),
      PARALLAX_SPRING,
    ),
  );

  const frameRotateX = useDerivedValue(() =>
    enableFrameTilt
      ? withSpring(
          interpolate(
            tiltX.value,
            [-MAX_TILT_X, MAX_TILT_X],
            [PARALLAX_MAX_FRAME_TILT, -PARALLAX_MAX_FRAME_TILT],
            Extrapolation.CLAMP,
          ),
          PARALLAX_SPRING,
        )
      : 0,
  );

  const frameRotateY = useDerivedValue(() =>
    enableFrameTilt
      ? withSpring(
          interpolate(
            tiltY.value,
            [-MAX_TILT_Y, MAX_TILT_Y],
            [-PARALLAX_MAX_FRAME_TILT, PARALLAX_MAX_FRAME_TILT],
            Extrapolation.CLAMP,
          ),
          PARALLAX_SPRING,
        )
      : 0,
  );

  const innerPhotoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: smoothOffsetX.value },
      { translateY: smoothOffsetY.value },
      { scale: PARALLAX_IMAGE_SCALE },
    ],
  }));

  const outerFrameStyle = useAnimatedStyle(() =>
    enableFrameTilt
      ? {
          transform: [
            { perspective: PARALLAX_PERSPECTIVE },
            { rotateX: `${frameRotateX.value}deg` },
            { rotateY: `${frameRotateY.value}deg` },
          ],
        }
      : {},
  );

  return { tilt, innerPhotoStyle, outerFrameStyle };
}
