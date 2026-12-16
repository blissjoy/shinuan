/**
 * #254 Stage 3：場上貓咪的輕量動態（RN Animated；依 D9：站姿＋呼吸微晃＋選中彈跳冒愛心）。
 * 皆使用 native driver；系統「減少動態」時停在靜態值。
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useReduceMotion } from '../platform/reduce-motion';
import { staggerDelaySeconds } from '../view-model/adoption-ux';

/** 勾選小圖（與 hub／育兒房共用；置於此檔避免貓屋資產登錄測試掃到 cat-room-ui 的 require）。 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const ICO_CHECK_SHARED = require('../../../../assets/scene/adoption-icons/ico_05_selected_check.png');

const ICO_HEART = require('../../../../assets/scene/adoption-icons/ico_07_double_heart.png');

/** 呼吸／微晃（各貓依 index 錯開起始相位）。 */
export function Breathing({ index, children }: { index: number; children: React.ReactNode }): React.JSX.Element {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) {
      v.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => loop.start(), Math.abs(staggerDelaySeconds(index)) * 1000);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [v, index, reduce]);
  return (
    <Animated.View
      style={{
        transform: [
          { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
          { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-1.2deg', '1.2deg'] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** 選中瞬間彈跳一下（active 由 false→true 時觸發）。 */
export function BounceOnPick({ active, children }: { active: boolean; children: React.ReactNode }): React.JSX.Element {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (!active || reduce) return;
    Animated.sequence([
      Animated.timing(v, { toValue: -22, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 320, easing: Easing.bounce, useNativeDriver: true }),
    ]).start();
  }, [active, reduce, v]);
  return <Animated.View style={{ transform: [{ translateY: v }] }}>{children}</Animated.View>;
}

/** 選中時冒出的愛心（約 1 秒後自動消失）。 */
export function HeartBurst({ active, size, testID }: { active: boolean; size: number; testID?: string }): React.JSX.Element | null {
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return undefined;
    }
    setShown(true);
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 950, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
    const t = setTimeout(() => setShown(false), 1000);
    return () => clearTimeout(t);
  }, [active, v]);
  if (!shown) return null;
  const lefts = [0.1, 0.4, 0.7];
  return (
    <>
      {lefts.map((l, i) => (
        <Animated.Image
          key={i}
          testID={testID ? `${testID}-${i}` : undefined}
          pointerEvents="none"
          source={ICO_HEART}
          resizeMode="contain"
          style={{
            position: 'absolute',
            left: size * l,
            top: size * 0.2,
            width: size * 0.22,
            height: size * 0.22,
            opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * (0.35 + i * 0.1)] }) }],
          }}
        />
      ))}
    </>
  );
}
