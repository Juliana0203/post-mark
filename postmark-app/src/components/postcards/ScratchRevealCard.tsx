import * as Haptics from 'expo-haptics';
import { useCallback, useId, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Mask,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { FONTS } from '../../theme/tokens';
import {
  appendPointToStroke,
  computeBrushWidth,
  createStroke,
  SCRATCH_HAPTIC_INTERVAL_MS,
  shouldAppendPoint,
  type ScratchPoint,
} from '../../utils/scratchPath';
import { hashString, seededRandom } from '../../utils/seededRandom';

interface Props {
  /** Semilla determinista para la textura metálica cepillada. */
  seed?: string;
  /** Permite notificar al contenedor (p. ej. postal interactiva) mientras se raspa. */
  onScratchingChange?: (scratching: boolean) => void;
}

interface ScratchState {
  strokes: string[];
  lastPoint: ScratchPoint | null;
}

let lastScratchHapticAt = 0;

function triggerScratchHaptic(force = false) {
  const now = Date.now();
  if (!force && now - lastScratchHapticAt < SCRATCH_HAPTIC_INTERVAL_MS) return;
  lastScratchHapticAt = now;
  Haptics.selectionAsync().catch(() => undefined);
}

/**
 * Capa superior de tinta plateada raspable con el dedo.
 * Usa un `<Mask>` SVG donde cada trazo negro borra el revestimiento metálico
 * para revelar en tiempo real el mensaje manuscrito que hay debajo.
 */
export function ScratchRevealCard({ seed = 'mystery', onScratchingChange }: Props) {
  const uid = `sc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const maskId = `${uid}m`;
  const gradId = `${uid}g`;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [{ strokes }, setScratch] = useState<ScratchState>({ strokes: [], lastPoint: null });

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) =>
      Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5 ? prev : { width, height },
    );
  }, []);

  const handleBegin = useCallback(
    (x: number, y: number) => {
      onScratchingChange?.(true);
      setScratch((prev) => ({
        strokes: [...prev.strokes, createStroke(x, y)],
        lastPoint: { x, y },
      }));
      triggerScratchHaptic(true);
    },
    [onScratchingChange],
  );

  const handleUpdate = useCallback((x: number, y: number) => {
    const next = { x, y };
    setScratch((prev) => {
      if (!shouldAppendPoint(prev.lastPoint, next)) return prev;
      if (prev.strokes.length === 0) {
        return { strokes: [createStroke(x, y)], lastPoint: next };
      }
      const updated = prev.strokes.slice();
      updated[updated.length - 1] = appendPointToStroke(updated[updated.length - 1], x, y);
      return { strokes: updated, lastPoint: next };
    });
    triggerScratchHaptic();
  }, []);

  const handleFinalize = useCallback(() => {
    setScratch((prev) => (prev.lastPoint === null ? prev : { ...prev, lastPoint: null }));
    onScratchingChange?.(false);
  }, [onScratchingChange]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .maxPointers(1)
        .shouldCancelWhenOutside(false)
        .runOnJS(true)
        .onBegin((e) => {
          handleBegin(e.x, e.y);
        })
        .onUpdate((e) => {
          handleUpdate(e.x, e.y);
        })
        .onFinalize(() => {
          handleFinalize();
        }),
    [handleBegin, handleFinalize, handleUpdate],
  );

  // Textura plateada determinista: vetas diagonales cepilladas y motas metálicas finas.
  const texture = useMemo(() => {
    const { width, height } = size;
    if (width <= 0 || height <= 0) return { streaks: [], specks: [] };
    const rnd = seededRandom(hashString(`foil:${seed}`));
    const streaks = Array.from({ length: 14 }, (_, i) => {
      const x = (i / 14) * (width + height) - height * 0.4;
      return {
        x1: x,
        y1: height,
        x2: x + height * 0.65,
        y2: 0,
        opacity: 0.08 + rnd() * 0.14,
        strokeWidth: 1 + rnd() * 2.5,
      };
    });
    const specks = Array.from({ length: 42 }, () => ({
      cx: rnd() * width,
      cy: rnd() * height,
      r: 0.6 + rnd() * 1.1,
      light: rnd() > 0.5,
      opacity: 0.18 + rnd() * 0.22,
    }));
    return { streaks, specks };
  }, [seed, size]);

  const brushWidth = computeBrushWidth(size.height);
  const hintSize = Math.max(9, Math.min(12, size.width * 0.068));

  return (
    <GestureDetector gesture={panGesture}>
      <View
        style={[StyleSheet.absoluteFill, styles.overlay]}
        onLayout={handleLayout}
        accessibilityLabel="Capa de tinta raspable"
      >
        {size.width > 0 && size.height > 0 ? (
          <Svg width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#B8BEC4" />
                <Stop offset="28%" stopColor="#DDE1E5" />
                <Stop offset="56%" stopColor="#A5ACB3" />
                <Stop offset="82%" stopColor="#CFD4D9" />
                <Stop offset="100%" stopColor="#9AA1A8" />
              </LinearGradient>
              <Mask id={maskId} x="0" y="0" width={size.width} height={size.height}>
                <Rect x={0} y={0} width={size.width} height={size.height} rx={6} fill="#FFFFFF" />
                {strokes.map((d, index) => (
                  <Path
                    key={index}
                    d={d}
                    stroke="#000000"
                    strokeWidth={brushWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}
              </Mask>
            </Defs>

            <G mask={`url(#${maskId})`}>
              <Rect x={0} y={0} width={size.width} height={size.height} rx={6} fill={`url(#${gradId})`} />
              {texture.streaks.map((s, i) => (
                <Line
                  key={`st${i}`}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  stroke="#FFFFFF"
                  strokeWidth={s.strokeWidth}
                  opacity={s.opacity}
                />
              ))}
              {texture.specks.map((p, i) => (
                <Circle
                  key={`sp${i}`}
                  cx={p.cx}
                  cy={p.cy}
                  r={p.r}
                  fill={p.light ? '#FFFFFF' : '#4E545B'}
                  opacity={p.opacity}
                />
              ))}
              <Rect
                x={3}
                y={3}
                width={Math.max(0, size.width - 6)}
                height={Math.max(0, size.height - 6)}
                rx={4}
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <SvgText
                x={size.width / 2}
                y={size.height / 2 - hintSize * 0.25}
                fill="#3E4348"
                fontSize={hintSize}
                fontWeight="600"
                fontFamily={FONTS.mono}
                textAnchor="middle"
                opacity={0.78}
              >
                {'Desliza para raspar'}
              </SvgText>
              <SvgText
                x={size.width / 2}
                y={size.height / 2 + hintSize * 1.15}
                fill="#3E4348"
                fontSize={hintSize}
                fontWeight="600"
                fontFamily={FONTS.mono}
                textAnchor="middle"
                opacity={0.78}
              >
                {'el mensaje'}
              </SvgText>
            </G>
          </Svg>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  overlay: {
    borderRadius: 6,
    overflow: 'hidden',
  },
});
