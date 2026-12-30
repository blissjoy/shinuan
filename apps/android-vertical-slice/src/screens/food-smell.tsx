/** 食物碗上方的臭味線（PRD §8.D 貓碗）；以短線段拼出 pet-session 的波浪形狀，減少動態時靜止。 */
import React from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { SMELL_CYCLE_MS, SMELL_LINES, SMELL_RECT, SMELL_STILL, SMELL_STROKES, smellFrame, smellStrength } from '@shinuan/pet-session';
import { useReduceMotion } from '../platform/reduce-motion';

/** 一個週期的取樣數；各線依錯開量換算自己的位置。 */
const SAMPLES = 24;

/** `scale` 為房間座標到畫面的倍率。 */
export function FoodSmell({ heavy, scale, style }: { heavy: boolean; scale: number; style: StyleProp<ViewStyle> }): React.JSX.Element {
  const reduce = useReduceMotion();
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(progress, { toValue: 1, duration: SMELL_CYCLE_MS, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      progress.setValue(0);
    };
  }, [reduce, progress]);
  const inputRange = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
  return (
    <View pointerEvents="none" testID="home-food-smell" style={[style, { opacity: smellStrength(heavy) }]}>
      {SMELL_LINES.map(line => {
        const frames = inputRange.map(t => smellFrame((t + line.phase) % 1));
        const still = smellFrame(SMELL_STILL);
        const motion = reduce
          ? { opacity: still.opacity, transform: [{ translateY: -still.rise * scale }] }
          : {
            opacity: progress.interpolate({ inputRange, outputRange: frames.map(f => f.opacity) }),
            transform: [{ translateY: progress.interpolate({ inputRange, outputRange: frames.map(f => -f.rise * scale) }) }],
          };
        return (
          <Animated.View key={line.phase} style={[{ position: 'absolute', left: 0, top: 0, width: SMELL_RECT.width * scale, height: SMELL_RECT.height * scale }, motion]}>
            {SMELL_STROKES.flatMap(stroke => line.points.slice(1).map((to, i) => {
              const from = line.points[i]!;
              const width = stroke.width * scale;
              const length = Math.hypot(to.x - from.x, to.y - from.y) * scale + width;
              return (
                <View key={`${stroke.color}-${i}`} style={{
                  position: 'absolute', width: length, height: width, borderRadius: width / 2, backgroundColor: stroke.color,
                  left: ((from.x + to.x) / 2) * scale - length / 2, top: ((from.y + to.y) / 2) * scale - width / 2,
                  transform: [{ rotate: `${Math.atan2(to.y - from.y, to.x - from.x)}rad` }],
                }} />
              );
            }))}
          </Animated.View>
        );
      })}
    </View>
  );
}
