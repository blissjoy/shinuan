import React from 'react';
import { Animated, BackHandler, Image, Pressable, StyleSheet } from 'react-native';
import { ADOPTED_CARD, createAdoptedCardTimer, type AdoptedCardTimer } from '@shinuan/pet-session';
import { COLORS } from './ui';

const ADOPTED_IMAGE = require('../../../../assets/scene/props/prop_adopted_sticker.png') as number;
const FADE_OUT_MS = 200;

/**
 * 領養完成畫面（#404）：等小貓準備好才淡出進貓家；關閉時機見 `createAdoptedCardTimer`。
 * 與貓家在同一個視窗、同一次繪製出現（D-UP-09）；用 `Modal` 會晚一點才蓋上，先露出後面的貓家。
 */
export function AdoptedCard({ reduceMotion, catSettled, onDone }: { readonly reduceMotion: boolean; readonly catSettled: boolean; readonly onDone: () => void }): React.JSX.Element {
  const latest = React.useRef({ reduceMotion, onDone });
  latest.current = { reduceMotion, onDone };
  const opacity = React.useRef(new Animated.Value(1)).current;
  const timer = React.useRef<AdoptedCardTimer | null>(null);
  React.useEffect(() => {
    let disposed = false;
    const finish = (): void => {
      if (!disposed) latest.current.onDone();
    };
    const t = createAdoptedCardTimer({
      setTimer: setTimeout,
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      onDone: () => {
        if (latest.current.reduceMotion) finish();
        else Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, useNativeDriver: true }).start(finish);
      },
    });
    timer.current = t;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      t.tap();
      return true;
    });
    return () => {
      disposed = true;
      t.dispose();
      back.remove();
    };
  }, [opacity]);
  React.useEffect(() => {
    timer.current?.settled(catSettled);
  }, [catSettled]);
  return (
    <Animated.View style={[s.cover, { opacity }]}>
      <Pressable testID="adopted-card" style={s.adopted} accessibilityRole="button" accessibilityLabel={ADOPTED_CARD.label} onPress={() => timer.current?.tap()}>
        <Image source={ADOPTED_IMAGE} style={s.adoptedImage} resizeMode="contain" fadeDuration={0} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1, elevation: 10, backgroundColor: COLORS.paper },
  adopted: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  adoptedImage: { width: '80%', maxWidth: ADOPTED_CARD.width, height: '70%', maxHeight: ADOPTED_CARD.height },
});
