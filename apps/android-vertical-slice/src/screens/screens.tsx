/** 垂直切片各步驟畫面（繁體中文）。流程狀態由 App 以 @shinuan/adoption-flow 派發；本檔只負責呈現。 */
import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { KittenView, LitterView, ParentPairView, PairingPreviewView } from '@shinuan/adoption-flow';
import { CatStage, type CatStageController, type StageRect, type StageSnapshot } from '../rive-stage/CatStage';
import { touchRegion, type TouchRegion } from '../../../../packages/cat-rive-bridge/src/touch';
import { WATER_FEEDBACK } from '../home/home-actions';
import type { HomeState } from '../home/home-actions';
import type { OverlayState, PerchGridPresetId } from '../overlay/overlay-bridge';
import { buildKittenCard } from '../view-model/kitten-card';
import { PET_NAME_MAX_LENGTH_HINT } from '../view-model/naming';
import { buildParentList, isOfferedPair, parentName, type ParentCardModel } from '../view-model/parents';
import { probabilitySegments } from '../view-model/flow';
import { CARDS_SHOWN } from '../perf/card-shown-tracker';
import { useCardUri, useStageSlots } from './hooks';
import { Button, COLORS, Chip, ErrorBox, styles as ui } from './ui';

export function EntryScreen({ onStart, extra }: { onStart: () => void; extra?: React.ReactNode }): React.JSX.Element {
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>歡迎來到拾暖伴伴</Text>
      <Text style={ui.body}>挑選爸爸媽媽，迎接一窩小貓，領養一隻帶回家。</Text>
      {extra}
      <Button label="開始育種" onPress={onStart} testID="btn-start" style={{ marginTop: 12 }} />
    </View>
  );
}

function ParentCard(props: { card: ParentCardModel; selected: boolean; onPick: (id: string) => void }): React.JSX.Element {
  const { card, selected } = props;
  return (
    <Pressable
      testID={`parent-${card.parentId}`}
      disabled={!card.selectable}
      onPress={() => props.onPick(card.parentId)}
      style={[ui.card, selected ? { borderWidth: 2, borderColor: COLORS.pinkStrong } : null, !card.selectable ? { backgroundColor: COLORS.disabledBg } : null]}
    >
      <Text style={ui.heading}>{card.name}</Text>
      <Text style={ui.body}>{card.breedLabel}</Text>
      <Chip label={card.roleLabel} bg={card.gender === 'male' ? COLORS.sky : COLORS.pink} />
      {card.lockedLabel ? <Text style={ui.secondary}>🔒 {card.lockedLabel}</Text> : selected ? <Text style={ui.secondary}>✔ 已選取</Text> : null}
    </Pressable>
  );
}

export function SelectParentsScreen(props: {
  pairs: readonly ParentPairView[];
  fatherId: string | null;
  motherId: string | null;
  onPickFather: (id: string) => void;
  onPickMother: (id: string) => void;
  onNext: () => void;
  /** R1：剩餘胎數、繼續上次那一胎等（由 App 提供）。 */
  extra?: React.ReactNode;
}): React.JSX.Element {
  const list = buildParentList(props.pairs);
  return (
    <View>
      {props.extra}
      <Text style={ui.heading}>選爸爸</Text>
      {list.fathers.map((c) => (
        <ParentCard key={c.parentId} card={c} selected={props.fatherId === c.parentId} onPick={props.onPickFather} />
      ))}
      <Text style={ui.heading}>選媽媽</Text>
      {list.mothers.map((c) => (
        <ParentCard key={c.parentId} card={c} selected={props.motherId === c.parentId} onPick={props.onPickMother} />
      ))}
      <Button label="下一步" testID="btn-next" disabled={!isOfferedPair(props.pairs, props.fatherId, props.motherId)} onPress={props.onNext} />
    </View>
  );
}

export function ConfirmPairingScreen(props: {
  preview: PairingPreviewView;
  onBirth: () => void;
  /** R1：有待領養的同配對一胎時顯示「繼續上次那一胎」。 */
  birthLabel?: string;
  extra?: React.ReactNode;
}): React.JSX.Element {
  const segs = probabilitySegments(props.preview);
  const bg = { likeFather: COLORS.card, likeMother: COLORS.butter, surprise: COLORS.pink } as const;
  return (
    <View>
      <View style={ui.card}>
        <Text style={ui.body}>
          {parentName(props.preview.fatherParentId)} × {parentName(props.preview.motherParentId)}
        </Text>
        <View style={s.bar} testID="probability-bar">
          {segs
            .filter((g) => g.pct > 0)
            .map((g) => (
            <View key={g.key} style={{ flex: g.pct, backgroundColor: bg[g.colorRole], justifyContent: 'center', alignItems: 'center' }}>
              <Text style={s.barText}>{g.pct}%</Text>
            </View>
          ))}
        </View>
        {segs.map((g) => (
          <Text key={g.key} style={ui.body}>
            {g.label}：{g.pct}%
          </Text>
        ))}
      </View>
      {props.extra}
      <Button label={props.birthLabel ?? '生一胎'} testID="btn-birth" onPress={props.onBirth} />
    </View>
  );
}

function KittenCard({ view, onOpen }: { view: KittenView; onOpen: (id: string) => void }): React.JSX.Element {
  const card = buildKittenCard(view);
  const img = useCardUri(view);
  return (
    <Pressable style={ui.card} onPress={() => onOpen(card.kittenId)} testID={`kitten-${card.kittenIndex}`}>
      <View style={s.cardImage}>
        {img.status === 'ok' ? (
          <Image
            source={{ uri: img.value }}
            style={s.cardImg}
            resizeMode="contain"
            onLoad={() => CARDS_SHOWN.markLoaded(card.kittenId)}
            onError={() => CARDS_SHOWN.markError(card.kittenId)}
          />
        ) : null}
        {img.status === 'loading' ? <ActivityIndicator /> : null}
        {img.status === 'error' ? <ErrorBox title="卡片合成失敗" message={img.message} /> : null}
      </View>
      <Text style={ui.heading}>
        #{card.kittenIndex + 1} {card.title}
      </Text>
      <View style={s.row}>
        <Chip label={card.genderLabel} bg={card.genderPairId === 'chip.pink' ? COLORS.pink : COLORS.sky} />
        {card.rareLabel ? <Chip label={card.rareLabel} /> : null}
        {card.quirkLabel ? <Chip label={card.quirkLabel} bg={COLORS.pink} /> : null}
        {card.summaryLabels.map((l) => (
          <Chip key={l} label={l} />
        ))}
      </View>
      {card.placeholderLabel ? <Chip label={card.placeholderLabel} /> : null}
    </Pressable>
  );
}

export function LitterScreen({
  litter,
  onOpen,
  extra,
  onRedraw,
}: {
  litter: LitterView;
  onOpen: (id: string) => void;
  extra?: React.ReactNode;
  /** R1：重抽此胎（需確認放棄）；未啟用 R1 時不提供。 */
  onRedraw?: () => void;
}): React.JSX.Element {
  return (
    <View>
      {extra}
      <Text style={ui.secondary}>
        litterSeed：{litter.litterSeed}　共 {litter.kittens.length} 隻
      </Text>
      {litter.kittens.map((k) => (
        <KittenCard key={k.kitten.kittenId} view={k} onOpen={onOpen} />
      ))}
      {onRedraw ? <Button label="重抽這一胎" variant="secondary" testID="btn-redraw" onPress={onRedraw} /> : null}
    </View>
  );
}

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

export function ViewKittenScreen(props: {
  litter: LitterView;
  kitten: KittenView;
  stageRef: React.Ref<CatStageController>;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onAdopt: () => void;
  onSwitch: (id: string) => void;
}): React.JSX.Element {
  const card = buildKittenCard(props.kitten);
  return (
    <View>
      <StageBox view={props.kitten} stageRef={props.stageRef} snapshot={props.snapshot} onState={props.onState} onStageRect={props.onStageRect} />
      <Text style={ui.heading}>
        #{card.kittenIndex + 1} {card.title}　{card.genderLabel}
      </Text>
      {card.placeholderLabel ? <Chip label={card.placeholderLabel} /> : null}
      <View style={s.row}>
        {props.litter.kittens.map((k) => (
          <Button
            key={k.kitten.kittenId}
            label={`第 ${k.kitten.kittenIndex + 1} 隻`}
            variant={k.kitten.kittenId === props.kitten.kitten.kittenId ? 'primary' : 'secondary'}
            onPress={() => props.onSwitch(k.kitten.kittenId)}
            testID={`switch-${k.kitten.kittenIndex}`}
            style={{ marginRight: 6, marginTop: 6 }}
          />
        ))}
      </View>
      <Button label="就是牠了，領養" testID="btn-adopt" onPress={props.onAdopt} style={{ marginTop: 10 }} />
    </View>
  );
}

export function NamingScreen(props: {
  kitten: KittenView;
  name: string;
  error: string | null;
  onName: (v: string) => void;
  onConfirm: () => void;
  /** R1：兄弟姊妹提示（S1-04:229）。 */
  extra?: React.ReactNode;
}): React.JSX.Element {
  const card = buildKittenCard(props.kitten);
  return (
    <View style={ui.card}>
      <Text style={ui.body}>
        {card.title}　{card.genderLabel}
      </Text>
      {props.extra}
      <Text style={ui.secondary}>名字需為 {PET_NAME_MAX_LENGTH_HINT}</Text>
      <TextInput testID="input-name" value={props.name} onChangeText={props.onName} placeholder="輸入名字" style={s.input} />
      {props.error ? <ErrorBox message={props.error} testID="naming-error" /> : null}
      <Button label="確認領養" testID="btn-confirm-name" onPress={props.onConfirm} />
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
  /** #248：放養到桌面；未提供（非 Android／模組缺）時不顯示入口。 */
  overlay?: HomeOverlayProps;
}): React.JSX.Element {
  const { home, overlay } = props;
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
      <StageBox view={props.kitten} stageRef={props.stageRef} snapshot={props.snapshot} onState={props.onState} onStageRect={props.onStageRect} onPress={props.onPet} home={home} />
      <Text style={s.feedback} testID="home-feedback">
        {home.feedback ?? (home.isSleeping ? '😴 呼嚕呼嚕…' : ' ')}
      </Text>
      <View style={s.row}>
        <Button label="摸頭" testID="btn-pet" onPress={() => props.onPet()} style={s.actionBtn} />
        <Button label="餵食" testID="btn-eat" onPress={props.onEat} style={s.actionBtn} />
        <Button label={home.isSleeping ? '醒來' : '睡覺'} testID="btn-sleep" onPress={props.onSleepToggle} style={s.actionBtn} />
        <Button label="喝水" testID="btn-water" onPress={props.onWater} style={s.actionBtn} />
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
  bar: { flexDirection: 'row', height: 32, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.textSecondary, marginVertical: 8 },
  barText: { fontSize: 13, color: COLORS.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  cardImage: { height: 200, alignItems: 'center', justifyContent: 'center' },
  cardImg: { width: '100%', height: '100%' },
  room: { position: 'absolute', bottom: 0, width: '100%', aspectRatio: 9 / 16, minHeight: 320 },
  cue: { position: 'absolute', top: 10, right: '7%' },
  prop: { position: 'absolute', bottom: 4, left: '8%' },
  cueImage: { width: 60, height: 60 },
  stage: { height: 320, backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderColor: COLORS.textSecondary, borderRadius: 10, padding: 10, marginVertical: 8, fontSize: 18, color: COLORS.text, backgroundColor: COLORS.paper },
  feedback: { fontSize: 16, color: COLORS.text, minHeight: 28, marginVertical: 6, textAlign: 'center' },
  actionBtn: { marginRight: 8, marginTop: 6 },
  bigBtn: { marginTop: 12, paddingVertical: 18 },
  awayBox: { height: 220, backgroundColor: COLORS.card, borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 16 },
});
