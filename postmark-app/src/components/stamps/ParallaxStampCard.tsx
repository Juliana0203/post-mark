import { memo, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import type { DeviceTilt } from '../../hooks/useDeviceTilt';
import { useStampParallax } from '../../hooks/useStampParallax';
import { COLORS } from '../../theme/tokens';
import { getStampPhotoRect, STAMP_ASPECT, StampCard } from './StampCard';

interface Props {
  imageUri: string;
  country: string;
  isoCountryCode?: string | null;
  width: number;
  seed?: string;
  /** Activa el sensor únicamente mientras el componente de detalle está montado y activo. */
  active?: boolean;
  /** Reutiliza la suscripción de inclinación de un contenedor padre (p. ej. InteractivePostcard). */
  tilt?: DeviceTilt;
  /** Aplica inclinación 3D inversa al marco perforado exterior (true por defecto). */
  enableFrameTilt?: boolean;
}

/** Estampilla con profundidad Parallax 2.5D: la foto interior se desplaza dentro del marco perforado. */
export const ParallaxStampCard = memo(function ParallaxStampCard({
  imageUri,
  country,
  isoCountryCode,
  width,
  seed,
  active = true,
  tilt,
  enableFrameTilt = true,
}: Props) {
  const height = width * STAMP_ASPECT;
  const photoRect = useMemo(() => getStampPhotoRect(width), [width]);
  const { innerPhotoStyle, outerFrameStyle } = useStampParallax({
    active,
    photoWidth: photoRect.width,
    photoHeight: photoRect.height,
    tilt,
    enableFrameTilt,
  });

  return (
    <Animated.View style={[{ width, height }, outerFrameStyle]}>
      <StampCard
        imageUri=""
        country={country}
        isoCountryCode={isoCountryCode}
        width={width}
        seed={seed}
      />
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
        <Animated.View style={[StyleSheet.absoluteFill, innerPhotoStyle]}>
          <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        </Animated.View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  photoWindow: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: COLORS.paperPassport,
  },
});
