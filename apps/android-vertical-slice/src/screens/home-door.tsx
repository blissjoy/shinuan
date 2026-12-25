/** 首頁牆角的家門圖（#370）；放在 `HOME_DOOR_SPRITE` 換算出的整張圖範圍內。 */
import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { HOME_NIGHT_TINT } from '@shinuan/pet-session';

const CLOSED = require('../../../../assets/scene/furniture/furn_cat_door__closed.png');
const OPEN = require('../../../../assets/scene/furniture/furn_cat_door__open.png');

export function HomeDoorArt(props: { locked: boolean; night: boolean }): React.JSX.Element {
  return (
    <>
      {/* 兩張都先掛載、只切換透明度，開關門時才不會閃一下空白。 */}
      <Image style={[s.art, !props.locked && s.hidden]} resizeMethod="resize" fadeDuration={0} source={CLOSED} />
      <Image style={[s.art, props.locked && s.hidden]} resizeMethod="resize" fadeDuration={0} source={OPEN} />
      {props.night ? <Image style={[s.art, s.night]} resizeMethod="resize" fadeDuration={0} source={props.locked ? CLOSED : OPEN} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  art: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  hidden: { opacity: 0 },
  night: { tintColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity },
});
