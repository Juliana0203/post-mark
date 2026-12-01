import { DeviceMotion } from 'expo-sensors';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useDerivedValue, useSharedValue, withSpring, type DerivedValue, type SharedValue } from 'react-native-reanimated';

export const MAX_TILT_X = 6;
export const MAX_TILT_Y = 8;

const RETURN_SPRING = { damping: 20, stiffness: 180, mass: 0.6 };
const RAD = 180 / Math.PI;
const SMOOTHING = 0.22;

const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

export interface DeviceTilt {
  /** Grados para rotateX (≈ -6…+6). */
  tiltX: SharedValue<number>;
  /** Grados para rotateY (≈ -8…+8). */
  tiltY: SharedValue<number>;
  /** 0…100: posición del brillo, opuesta a la inclinación. */
  glarePosition: DerivedValue<number>;
}

/**
 * Inclinación suavizada del dispositivo. El sensor solo está suscrito mientras
 * `active` sea true y la app esté en primer plano.
 */
export function useDeviceTilt(active: boolean): DeviceTilt {
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const glarePosition = useDerivedValue(() => Math.max(0, Math.min(100, 50 - (tiltY.value / MAX_TILT_Y) * 50)));

  useEffect(() => {
    let subscription: { remove: () => void } | null = null;
    let cancelled = false;

    const stop = () => {
      subscription?.remove();
      subscription = null;
      tiltX.value = withSpring(0, RETURN_SPRING);
      tiltY.value = withSpring(0, RETURN_SPRING);
    };

    const start = async () => {
      if (subscription || cancelled) return;
      try {
        if (!(await DeviceMotion.isAvailableAsync()) || cancelled || subscription) return;
      } catch {
        return;
      }
      DeviceMotion.setUpdateInterval(16);
      // Referencia relativa: la postura inicial del teléfono es la posición neutra.
      let base: { beta: number; gamma: number } | null = null;
      let fx = 0;
      let fy = 0;
      subscription = DeviceMotion.addListener(({ rotation }) => {
        if (!rotation) return;
        if (!base) base = { beta: rotation.beta, gamma: rotation.gamma };
        // La referencia deriva muy despacio para que el reposo vuelva al centro.
        base.beta += (rotation.beta - base.beta) * 0.002;
        base.gamma += (rotation.gamma - base.gamma) * 0.002;
        const targetX = clamp((rotation.beta - base.beta) * RAD * 0.35, MAX_TILT_X);
        const targetY = clamp((rotation.gamma - base.gamma) * RAD * 0.45, MAX_TILT_Y);
        // Filtro EMA directo en 60 Hz: suaviza el ruido sin crear 120 resortes/seg.
        fx += (targetX - fx) * SMOOTHING;
        fy += (targetY - fy) * SMOOTHING;
        tiltX.value = fx;
        tiltY.value = fy;
      });
    };

    const sync = (state: AppStateStatus) => {
      if (active && state === 'active') void start();
      else stop();
    };

    sync(AppState.currentState);
    const appSub = AppState.addEventListener('change', sync);
    return () => {
      cancelled = true;
      appSub.remove();
      subscription?.remove();
      subscription = null;
    };
  }, [active, tiltX, tiltY]);

  return { tiltX, tiltY, glarePosition };
}
