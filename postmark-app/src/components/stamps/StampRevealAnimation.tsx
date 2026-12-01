import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useStampParallax } from '../../hooks/useStampParallax';
import { COLORS } from '../../theme/tokens';
import { HolographicShine } from './HolographicShine';
import { getStampPhotoRect, STAMP_ASPECT, StampCard } from './StampCard';

/**
 * Cronograma de revelado de estampilla (~1.8 s):
 * - Fase 1 (0–300 ms): entrada elástica del marco perforado vacío en papel crema.
 * - Fase 2 (300–1400 ms): revelado gradual de la foto desde tono sepia/desaturado cálido al color real.
 * - Fase 3 (1400–1780 ms): caída seca del matasellos (escala 1.6 -> 1.0) con impacto háptico fuerte.
 */
export const REVEAL_TIMING = {
  frameDurationMs: 300,
  photoDelayMs: 300,
  photoDurationMs: 1100,
  postmarkDelayMs: 1400,
  postmarkDurationMs: 380,
  totalDurationMs: 1780,
} as const;

const FRAME_SPRING = { damping: 18, stiffness: 220, mass: 0.7 };
const RECOIL_SPRING = { damping: 20, stiffness: 360, mass: 0.5 };
const DRY_IMPACT_EASING = Easing.bezier(0.55, 0, 0.92, 0.2);

interface Props {
  width: number;
  imageUri: string;
  country: string;
  isoCountryCode?: string | null;
  seed?: string;
  /** Matasellos de tinta que cae en la Fase 3. */
  postmark: ReactNode;
  /** Desplazamiento desde la esquina inferior derecha para posicionar el matasellos. */
  postmarkOffset: number;
  /** Activa el brillo holográfico y el parallax 2.5D con giroscopio. */
  shineActive?: boolean;
  /** Si true al montar, muestra el estado final revelado sin repetir la secuencia. */
  skipAnimation?: boolean;
  /** Se invoca exactamente al asentarse el matasellos (fin de Fase 3). */
  onRevealComplete?: () => void;
}

export function StampRevealAnimation({
  width,
  imageUri,
  country,
  isoCountryCode,
  seed,
  postmark,
  postmarkOffset,
  shineActive = true,
  skipAnimation = false,
  onRevealComplete,
}: Props) {
  const height = width * STAMP_ASPECT;
  const photoRect = useMemo(() => getStampPhotoRect(width), [width]);
  // Se congela al montar para que actualizar `skipAnimation` tras el impacto no cancele el recoil.
  const [initialSkip] = useState(skipAnimation);
  const onCompleteRef = useRef(onRevealComplete);

  const { tilt, innerPhotoStyle, outerFrameStyle } = useStampParallax({
    active: shineActive,
    photoWidth: photoRect.width,
    photoHeight: photoRect.height,
    enableFrameTilt: true,
  });

  useEffect(() => {
    onCompleteRef.current = onRevealComplete;
  }, [onRevealComplete]);

  // Fase 1: entrada del marco perforado
  const frameOpacity = useSharedValue(initialSkip ? 1 : 0);
  const frameScale = useSharedValue(initialSkip ? 1 : 0.88);
  const frameTranslateY = useSharedValue(initialSkip ? 0 : 14);

  // Fase 2: revelado químico de la foto (opacidad 0->1 + sepia cálido -> color real)
  const photoProgress = useSharedValue(initialSkip ? 1 : 0);

  // Fase 3: caída seca del matasellos (escala 1.6 -> 1.0) + leve retroceso del papel
  const postmarkProgress = useSharedValue(initialSkip ? 1 : 0);
  const impactRecoil = useSharedValue(1);

  const handleImpact = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    impactRecoil.set(
      withSequence(
        withTiming(0.985, { duration: 45, easing: Easing.out(Easing.quad) }),
        withSpring(1, RECOIL_SPRING),
      ),
    );
    onCompleteRef.current?.();
  }, [impactRecoil]);

  useEffect(() => {
    if (initialSkip) return;

    // Fase 1 (0–300 ms): aparece el marco perforado vacío con ligera escala elástica.
    frameOpacity.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }));
    frameScale.set(withSpring(1, FRAME_SPRING));
    frameTranslateY.set(withSpring(0, FRAME_SPRING));

    // Fase 2 (300–1400 ms): emerge la fotografía pasando de sepia/desaturado cálido a su color original.
    photoProgress.set(
      withDelay(
        REVEAL_TIMING.photoDelayMs,
        withTiming(1, {
          duration: REVEAL_TIMING.photoDurationMs,
          easing: Easing.out(Easing.cubic),
        }),
      ),
    );

    // Fase 3 (1400–1780 ms): el matasellos cae desde arriba (1.6 -> 1.0) con impacto seco y háptico fuerte.
    postmarkProgress.set(
      withDelay(
        REVEAL_TIMING.postmarkDelayMs,
        withTiming(
          1,
          {
            duration: REVEAL_TIMING.postmarkDurationMs,
            easing: DRY_IMPACT_EASING,
          },
          (finished) => {
            if (finished) scheduleOnRN(handleImpact);
          },
        ),
      ),
    );

    return () => {
      cancelAnimation(frameOpacity);
      cancelAnimation(frameScale);
      cancelAnimation(frameTranslateY);
      cancelAnimation(photoProgress);
      cancelAnimation(postmarkProgress);
      cancelAnimation(impactRecoil);
    };
  }, [
    frameOpacity,
    frameScale,
    frameTranslateY,
    handleImpact,
    impactRecoil,
    initialSkip,
    photoProgress,
    postmarkProgress,
  ]);

  const stampContainerStyle = useAnimatedStyle(() => ({
    opacity: frameOpacity.value,
    transform: [
      { translateY: frameTranslateY.value },
      { scale: frameScale.value * impactRecoil.value },
    ],
  }));

  const photoLayerStyle = useAnimatedStyle(() => ({
    opacity: photoProgress.value,
  }));

  // Tinte sepia cálido que domina al iniciar el revelado y desaparece al llegar al color original.
  const sepiaAmberStyle = useAnimatedStyle(() => ({
    opacity: interpolate(photoProgress.value, [0, 0.28, 0.72, 1], [0, 0.52, 0.22, 0]),
  }));

  // Velo crema desaturado que suaviza el contraste inicial imitando papel fotográfico analógico.
  const sepiaVeilStyle = useAnimatedStyle(() => ({
    opacity: interpolate(photoProgress.value, [0, 0.22, 0.65, 1], [0, 0.34, 0.12, 0]),
  }));

  const postmarkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(postmarkProgress.value, [0, 0.12, 1], [0, 1, 1]),
    transform: [
      { translateY: interpolate(postmarkProgress.value, [0, 1], [-48, 0]) },
      { scale: interpolate(postmarkProgress.value, [0, 1], [1.6, 1.0]) },
      { rotate: `${interpolate(postmarkProgress.value, [0, 1], [-8, 0])}deg` },
    ],
  }));

  return (
    <Animated.View style={[{ width, height }, stampContainerStyle]}>
      <Animated.View style={[{ width, height }, outerFrameStyle]}>
        <HolographicShine width={width} height={height} active={shineActive} tilt={tilt}>
          <View style={{ width, height }}>
            {/* Marco perforado de papel crema vacío (Fase 1) */}
            <StampCard
              imageUri=""
              country={country}
              isoCountryCode={isoCountryCode}
              width={width}
              seed={seed}
            />

            {/* Ventana de revelado fotográfico + profundidad parallax 2.5D (Fase 2) */}
            <View
              style={[
                styles.photoWindow,
                {
                  left: photoRect.x,
                  top: photoRect.y,
                  width: photoRect.width,
                  height: photoRect.height,
                },
              ]}
            >
              <Animated.View style={[StyleSheet.absoluteFill, photoLayerStyle]}>
                <Animated.View style={[StyleSheet.absoluteFill, innerPhotoStyle]}>
                  <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                </Animated.View>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sepiaAmber, sepiaAmberStyle]} />
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sepiaVeil, sepiaVeilStyle]} />
            </View>
          </View>
        </HolographicShine>

        {/* Matasellos con caída seca e impacto háptico (Fase 3) */}
        <Animated.View
          pointerEvents="none"
          style={[styles.postmarkWrap, { right: -postmarkOffset, bottom: -postmarkOffset }, postmarkStyle]}
        >
          {postmark}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  photoWindow: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: COLORS.paperPassport,
  },
  sepiaAmber: {
    backgroundColor: '#8F6A3E',
  },
  sepiaVeil: {
    backgroundColor: '#EBE0CC',
  },
  postmarkWrap: {
    position: 'absolute',
  },
});
