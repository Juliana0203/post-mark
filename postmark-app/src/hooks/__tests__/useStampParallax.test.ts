import {
  computeParallaxBounds,
  PARALLAX_IMAGE_SCALE,
  PARALLAX_MAX_FRAME_TILT,
  PARALLAX_MAX_OFFSET,
  PARALLAX_PERSPECTIVE,
} from '../useStampParallax';

jest.mock('react-native-reanimated', () => ({
  Extrapolation: { CLAMP: 'clamp' },
  interpolate: jest.fn(),
  useAnimatedStyle: jest.fn(() => ({})),
  useDerivedValue: jest.fn((fn: () => number) => ({ value: fn() })),
  useSharedValue: jest.fn((v: number) => ({ value: v })),
  withSpring: jest.fn((v: number) => v),
}));

jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: jest.fn(() => Promise.resolve(false)),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

describe('useStampParallax constants and bounds', () => {
  it('mantiene constantes de escala 1.12, tope ±12px, inclinación ≤ 5° y perspective 800', () => {
    expect(PARALLAX_IMAGE_SCALE).toBe(1.12);
    expect(PARALLAX_MAX_OFFSET).toBe(12);
    expect(PARALLAX_MAX_FRAME_TILT).toBe(5);
    expect(PARALLAX_PERSPECTIVE).toBe(800);
  });

  it('limita el desplazamiento al tope ±12px en estampillas grandes', () => {
    expect(computeParallaxBounds(240, 300)).toEqual({ maxOffsetX: 12, maxOffsetY: 12 });
  });

  it('evita bordes vacíos ajustando el desplazamiento en estampillas compactas', () => {
    // 100px * (1.12 - 1) / 2 = 6px de margen seguro por lado
    const bounds = computeParallaxBounds(100, 125);
    expect(bounds.maxOffsetX).toBeCloseTo(6, 5);
    expect(bounds.maxOffsetY).toBeCloseTo(7.5, 5);
  });
});
