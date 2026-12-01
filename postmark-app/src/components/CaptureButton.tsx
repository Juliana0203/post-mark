import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { COLORS } from '../theme/tokens';

interface Props {
  onPress: () => void;
  disabled?: boolean;
}

const SPRING = { damping: 16, stiffness: 320, mass: 0.6 };

export function CaptureButton({ onPress, disabled }: Props) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        scale.set(withSpring(0.88, SPRING));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, SPRING));
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Capturar foto"
    >
      <Animated.View style={[styles.outer, animatedStyle, { opacity: disabled ? 0.5 : 1 }]}>
        <View style={styles.inner} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: 82, height: 82, borderRadius: 41, borderWidth: 3, borderColor: COLORS.paper,
    alignItems: 'center', justifyContent: 'center',
  },
  inner: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.paper },
});
