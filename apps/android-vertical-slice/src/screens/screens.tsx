/** 垂直切片各步驟畫面（繁體中文）。流程狀態由 App 以 @shinuan/adoption-flow 派發；本檔只負責呈現。 */
import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { KittenView } from '@shinuan/adoption-flow';
import { CatStage, type CatStageController, type StageRect, type StageSnapshot } from '../rive-stage/CatStage';
import { touchRegion, type TouchRegion } from '@shinuan/cat-rive-bridge';
import { WATER_FEEDBACK, formatNeedsLine } from '../home/home-actions';
import type { NeedsAndCoins } from '../game-session/game-session';
import type { HomeState } from '../home/home-actions';
import type { OverlayState, PerchGridPresetId } from '../overlay/overlay-bridge';
import { homeInteractionDisabled, homeStageTapDisabled } from '../view-model/adoption-ux';
import { useStageSlots } from './hooks';
import { Button, COLORS, ErrorBox, styles as ui } from './ui';

/** 單實例 Rive 舞台區塊：換貓（kittenKey 改變）時 CatStage 先卸載舊實例；合成／載入失敗顯示階段與訊息，不留白。 */
export function StageBox(props: {
  view: KittenView;
  stageRef: React.Ref<CatStageController>;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onPress?: (region: TouchRegion) => void;
  home?: HomeState;
}): React.JSX.Element {
  const frame = React.useRef({ width: 0, height: 0 });
  const { home } = props;
  const cue = home?.isSleeping ? require('../../../../assets/scene/status-icons/icon_sleep_zzz.png')
    : home?.region === 'tail' ? require('../../../../assets/scene/status-icons/icon_ball.png')
    : home?.coreAnimIndex === 5 ? require('../../../../assets/scene/status-icons/icon_heart.png')
    : home?.coreAnimIndex === 4 ? require('../../../../assets/scene/props/prop_kibble_bowl.png')
    : home?.feedback === WATER_FEEDBACK ? require('../../../../assets/scene/props/prop_water_bowl.png') : null;
  const { slots, error } = useStageSlots(props.view);
  const kittenKey = props.view.kitten.kittenId;
  const snap = props.snapshot && props.snapshot.kittenKey === kittenKey ? props.snapshot : null;
  return (
    <View>
      <Pressable disabled={!props.onPress} style={s.stage} testID="stage"
        onLayout={e => { frame.current = e.nativeEvent.layout; }}
        onPress={e => {
          const { locationX, locationY } = e.nativeEvent;
          const part = touchRegion(locationX, locationY, frame.current.width, frame.current.height);
          if (part) props.onPress?.(part);
        }}>
        {home && <Image style={s.room} resizeMode="cover" source={home.isSleeping
          ? require('../../../../assets/scene/backgrounds/room_bg__cozy_night.png')
          : require('../../../../assets/scene/backgrounds/room_bg__warm_day.png')} />}
        <CatStage ref={props.stageRef} slots={slots} kittenKey={kittenKey} onState={props.onState} onStageRect={props.onStageRect} />
        {cue && <View pointerEvents="none" style={home?.isSleeping || home?.coreAnimIndex === 5 ? s.cue : s.prop}>
          <Image source={cue} style={s.cueImage} resizeMode="contain" />
        </View>}
        {!error && (snap === null || snap.status === 'loading' || snap.status === 'idle') ? (
          <View style={s.overlay} pointerEvents="none">
            <ActivityIndicator />
            <Text style={ui.secondary}>載入小貓中…</Text>
          </View>
        ) : null}
      </Pressable>
      {error ? <ErrorBox title="合成失敗（compose）" message={error} testID="stage-error" /> : null}
      {snap?.error ? <ErrorBox title={`Rive 載入失敗（階段：${snap.error.phase}）`} message={snap.error.message} testID="stage-error" /> : null}
    </View>
  );
}

export function HomeScreen(props: {
  name: string;
  kitten: KittenView;
  home: HomeState;
  stageRef: React.Ref<CatStageController>;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onPet: (region?: TouchRegion) => void;
  onEat: () => void;
  onSleepToggle: () => void;
  onWater: () => void;
  /** #323 PR-2：需求與積分（整數文字列）；尚無 GameState 時為 null。 */
  needs?: NeedsAndCoins | null;
  /** #323 PR-2：常駐提示（例如存檔版本較新、儲存失敗）；null 不顯示。 */
  notice?: string | null;
  /** D-263-40：存檔版本較新、互動鎖住時為 true，四顆互動按鈕停用。 */
  futureLocked?: boolean;
  /** #248：放養到桌面；未提供（非 Android／模組缺）時不顯示入口。 */
  overlay?: HomeOverlayProps;
}): React.JSX.Element {
  const { home, overlay } = props;
  const off = homeInteractionDisabled(props.futureLocked === true);
  const away = overlay !== undefined && (overlay.state.phase === 'running' || overlay.state.phase === 'stopping');
  if (away && overlay) {
    // D2：放養中暫停室內舞台，同一隻貓不同時出現在室內與桌面。
    return (
      <View>
        <Text style={ui.heading} testID="home-name">
          {props.name} 的家
        </Text>
        <View style={s.awayBox}>
          <Text style={ui.heading} testID="overlay-away-text">
            {props.name} 正在手機桌面玩耍中
          </Text>
          {overlay.state.notificationDenied ? (
            <Text style={ui.secondary} testID="overlay-notification-denied">
              通知未授權，請回 App 點「叫牠回家」
            </Text>
          ) : null}
        </View>
        <Button label="叫牠回家" testID="btn-overlay-stop" onPress={overlay.onStop} disabled={overlay.state.phase === 'stopping'} style={s.bigBtn} />
        <Button label="去桌面看牠" testID="btn-overlay-desktop" variant="secondary" onPress={overlay.onGoDesktop} style={s.actionBtn} />
        <GridControls overlay={overlay} />
        {overlay.state.error ? <ErrorBox message={overlay.state.error} testID="overlay-error" /> : null}
      </View>
    );
  }
  return (
    <View>
      <Text style={ui.heading} testID="home-name">
        {props.name} 的家
      </Text>
      <StageBox view={props.kitten} stageRef={props.stageRef} snapshot={props.snapshot} onState={props.onState} onStageRect={props.onStageRect} onPress={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.onPet} home={home} />
      <Text style={s.feedback} testID="home-feedback">
        {home.feedback ?? (home.isSleeping ? '😴 呼嚕呼嚕…' : ' ')}
      </Text>
      {props.needs ? (
        <Text style={ui.secondary} testID="home-needs">
          {formatNeedsLine(props.needs)}
        </Text>
      ) : null}
      {props.notice ? <ErrorBox message={props.notice} testID="home-notice" /> : null}
      <View style={s.row}>
        <Button label="摸頭" testID="btn-pet" onPress={() => props.onPet()} disabled={off.pet} style={s.actionBtn} />
        <Button label="餵食" testID="btn-eat" onPress={props.onEat} disabled={off.eat} style={s.actionBtn} />
        <Button label={home.isSleeping ? '醒來' : '睡覺'} testID="btn-sleep" onPress={props.onSleepToggle} disabled={off.sleep} style={s.actionBtn} />
        <Button label="喝水" testID="btn-water" onPress={props.onWater} disabled={off.water} style={s.actionBtn} />
        {overlay ? (
          <Button label="放養到桌面" testID="btn-overlay-start" onPress={overlay.onStart} disabled={overlay.state.phase !== 'idle'} style={s.actionBtn} />
        ) : null}
      </View>
      {overlay ? <GridControls overlay={overlay} /> : null}
      {overlay?.state.permissionRequired ? (
        <View testID="overlay-permission-hint">
          <Text style={ui.secondary}>放養需要開啟「顯示在其他應用程式上層」權限，開啟後回到 App 即可再試一次。</Text>
          <Button label="前往系統設定" testID="btn-overlay-settings" variant="secondary" onPress={overlay.onOpenSettings} style={s.actionBtn} />
        </View>
      ) : null}
      {overlay?.state.error ? <ErrorBox message={overlay.state.error} testID="overlay-error" /> : null}
    </View>
  );
}

const GRID_LABELS: ReadonlyArray<{ id: PerchGridPresetId; label: string }> = [
  { id: '4x5', label: '4×5' },
  { id: '4x6', label: '4×6' },
  { id: '5x6', label: '5×6' },
];

/** 桌面跳台格線切換與 5 秒預覽（在家與放養中皆可）。 */
function GridControls(props: { overlay: HomeOverlayProps }): React.JSX.Element {
  const { overlay } = props;
  return (
    <View testID="overlay-grid-controls">
      <Text style={ui.secondary}>桌面格線</Text>
      <View style={s.row}>
        {GRID_LABELS.map((g) => (
          <Button
            key={g.id}
            label={g.label}
            testID={`btn-grid-${g.id}`}
            variant={overlay.state.gridPreset === g.id ? 'primary' : 'secondary'}
            onPress={() => overlay.onGridPreset(g.id)}
            style={s.actionBtn}
          />
        ))}
        <Button label="預覽格線 5 秒" testID="btn-grid-preview" variant="secondary" onPress={overlay.onPreviewGrid} style={s.actionBtn} />
      </View>
    </View>
  );
}

/** HomeScreen 放養區塊所需（純展示，狀態由 App 的 overlay controller 提供）。 */
export interface HomeOverlayProps {
  state: OverlayState;
  onStart: () => void;
  onStop: () => void;
  onGoDesktop: () => void;
  onOpenSettings: () => void;
  onGridPreset: (preset: PerchGridPresetId) => void;
  onPreviewGrid: () => void;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  room: { position: 'absolute', bottom: 0, width: '100%', aspectRatio: 9 / 16, minHeight: 320 },
  cue: { position: 'absolute', top: 10, right: '7%' },
  prop: { position: 'absolute', bottom: 4, left: '8%' },
  cueImage: { width: 60, height: 60 },
  stage: { height: 320, backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  feedback: { fontSize: 16, color: COLORS.text, minHeight: 28, marginVertical: 6, textAlign: 'center' },
  actionBtn: { marginRight: 8, marginTop: 6 },
  bigBtn: { marginTop: 12, paddingVertical: 18 },
  awayBox: { height: 220, backgroundColor: COLORS.card, borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 16 },
});
