import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import type { DraftStamp } from '../../types/stamp';
import type { AudioCapsuleUpdate } from './InkAudioWaveform';
import { PostcardBack } from './PostcardBack';
import { PostcardFront, POSTCARD_ASPECT } from './PostcardFront';

interface Props {
  stamp: DraftStamp;
  width: number;
  onAudioChange?: (audio: AudioCapsuleUpdate) => void;
}

const SPRING = { damping: 15, stiffness: 120 };

export function PostcardCard({ stamp, width, onAudioChange }: Props) {
  const rotation = useSharedValue(0);
  const [flipped, setFlipped] = useState(false);
  const [scratchMode, setScratchMode] = useState(false);
  const height = width / POSTCARD_ASPECT;

  const toggle = () => {
    if (flipped && scratchMode) return;
    const next = !flipped;
    setFlipped(next);
    rotation.value = withSpring(next ? 180 : 0, SPRING);
  };

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${rotation.value}deg` }],
  }));

  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${rotation.value + 180}deg` }],
  }));

  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel="Voltear postal" style={{ width, height }}>
      <Animated.View style={[styles.face, frontStyle]} pointerEvents={flipped ? 'none' : 'auto'}>
        <PostcardFront stamp={stamp} width={width} />
      </Animated.View>
      <Animated.View style={[styles.face, backStyle]} pointerEvents={flipped ? 'auto' : 'none'}>
        <PostcardBack
          stamp={stamp}
          width={width}
          editable={false}
          allowScratch
          allowAudio={Boolean(onAudioChange)}
          onAudioChange={onAudioChange}
          onScratchModeChange={setScratchMode}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: {
    position: 'absolute',
    backfaceVisibility: 'hidden',
  },
});
