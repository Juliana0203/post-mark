import { getStampPhotoRect } from '../StampCard';
import { REVEAL_TIMING } from '../StampRevealAnimation';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Heavy: 'heavy' },
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView' },
  Easing: {
    bezier: jest.fn(() => jest.fn()),
    cubic: jest.fn(),
    quad: jest.fn(),
    out: jest.fn(() => jest.fn()),
  },
  cancelAnimation: jest.fn(),
  interpolate: jest.fn(),
  useAnimatedStyle: jest.fn(() => ({})),
  useSharedValue: jest.fn((v: number) => ({ value: v, set: jest.fn() })),
  withDelay: jest.fn((_, anim) => anim),
  withSequence: jest.fn((...anims) => anims),
  withSpring: jest.fn((v) => v),
  withTiming: jest.fn((v) => v),
}));

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: jest.fn(),
}));

describe('StampRevealAnimation timing & geometry', () => {
  it('mantiene las 3 fases dentro de ~1.8s (0-300ms, 300-1400ms, 1400-1800ms)', () => {
    expect(REVEAL_TIMING.frameDurationMs).toBe(300);
    expect(REVEAL_TIMING.photoDelayMs).toBe(300);
    expect(REVEAL_TIMING.photoDelayMs + REVEAL_TIMING.photoDurationMs).toBe(1400);
    expect(REVEAL_TIMING.postmarkDelayMs).toBe(1400);
    expect(REVEAL_TIMING.postmarkDelayMs + REVEAL_TIMING.postmarkDurationMs).toBe(REVEAL_TIMING.totalDurationMs);
    expect(REVEAL_TIMING.totalDurationMs).toBeGreaterThanOrEqual(1700);
    expect(REVEAL_TIMING.totalDurationMs).toBeLessThanOrEqual(1850);
  });

  it('calcula getStampPhotoRect proporcional al ancho del sello', () => {
    const rect = getStampPhotoRect(200);
    expect(rect).toEqual({ x: 20, y: 20, width: 160, height: 200 });
  });
});
