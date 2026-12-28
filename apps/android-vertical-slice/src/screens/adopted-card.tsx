import React from 'react';
import { Image, Modal, Pressable, StyleSheet } from 'react-native';
import { ADOPTED_CARD, createAdoptedCardTimer, type AdoptedCardTimer } from '@shinuan/pet-session';
import { COLORS } from './ui';

const ADOPTED_IMAGE = require('../../../../assets/scene/props/prop_adopted_sticker.png') as number;

/** 領養完成畫面（#404）：等小貓準備好才進貓家；關閉時機見 `createAdoptedCardTimer`。 */
export function AdoptedCard({ reduceMotion, catSettled, onDone }: { readonly reduceMotion: boolean; readonly catSettled: boolean; readonly onDone: () => void }): React.JSX.Element {
  const done = React.useRef(onDone);
  done.current = onDone;
  const timer = React.useRef<AdoptedCardTimer | null>(null);
  React.useEffect(() => {
    const t = createAdoptedCardTimer({ setTimer: setTimeout, clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>), onDone: () => done.current() });
    timer.current = t;
    return t.dispose;
  }, []);
  React.useEffect(() => {
    timer.current?.settled(catSettled);
  }, [catSettled]);
  const tap = (): void => timer.current?.tap();
  return (
    <Modal visible transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={tap}>
      <Pressable testID="adopted-card" style={s.adopted} accessibilityRole="button" accessibilityLabel={ADOPTED_CARD.label} onPress={tap}>
        <Image source={ADOPTED_IMAGE} style={s.adoptedImage} resizeMode="contain" fadeDuration={0} />
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  adopted: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.paper },
  adoptedImage: { width: '80%', maxWidth: ADOPTED_CARD.width, height: '70%', maxHeight: ADOPTED_CARD.height },
});
