/**
 * SCR-ADOPT-02A／02B 爸爸／媽媽貓屋（Android，#201）。
 * 只負責呈現：選取、分頁、資訊卡文字全部取自 view-model/cat-room.ts；UI 不解讀基因型。
 * 資產以 Metro 靜態 require（路徑須與 assets/scene/manifest.json 一致，見 CAT_ROOM_ASSET_PATHS）。
 * 貓咪複用 compose-service.getAppearanceCardUri（7 層 2D 合成）；無外觀或合成失敗時退回色塊／名稱。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ParentView } from '@shinuan/adoption-flow';
import { cancelComposeGroup, getAppearanceCardUri, newComposeGroupId } from '../compose/compose-service';
import {
  buildCatRoomView,
  changeCatRoomPage,
  createCatRoomState,
  selectCatInRoom,
  selectCatRoomBreed,
  CAT_ROOM_BASE_ASPECT,
  type CatRoomRole,
  type CatRoomState,
} from '../view-model/cat-room';
import {
  CAT_ROOM_DRAWER_DEFAULT_COLLAPSED,
  DOUBLE_TAP_WINDOW_MS,
  EMPTY_PICK_STATE,
  cancelFocus,
  focusCat,
  isDoubleTap,
  togglePick,
  type PickState,
} from '../view-model/adoption-ux';
import { BounceOnPick, Breathing, HeartBurst, ICO_CHECK_SHARED } from './motion';
import { COLORS } from './ui';

const FONT = 'jf-openhuninn';

const BG_FATHER = require('../../../../assets/scene/backgrounds/room_bg__father_room.png');
const BG_MOTHER = require('../../../../assets/scene/backgrounds/room_bg__mother_room.png');
const ICO_BACK = require('../../../../assets/scene/adoption-icons/ico_01_back_arrow.png');
const ICO_CHEVRON = require('../../../../assets/scene/adoption-icons/ico_02_room_chevron_left.png');
const ICO_DROPDOWN = require('../../../../assets/scene/adoption-icons/ico_03_breed_dropdown.png');
const ICO_MALE = require('../../../../assets/scene/adoption-icons/ico_04a_gender_male.png');
const ICO_FEMALE = require('../../../../assets/scene/adoption-icons/ico_04b_gender_female.png');
const ICO_CHECK = ICO_CHECK_SHARED;
const ICO_HEART = require('../../../../assets/scene/adoption-icons/ico_07_double_heart.png');
const ICO_PAW = require('../../../../assets/scene/adoption-icons/ico_06_cat_paw.png');
const VFX_ZZZ = require('../../../../assets/scene/adoption-icons/vfx_02_sleep_zzz.png');

const DRAWER_BG = '#FBF4EA';
const CONFIRM_BG = '#E8A6A0';
const SPOT_GOLD = '#FFD98A';
const DRAWER_HEIGHT = 152;

type PetAppearance = ParentView['displayAppearance'];

function appearanceKey(appearance: PetAppearance): string {
  const str = JSON.stringify(appearance);
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** 7 層合成貓；合成中／失敗／無外觀時以色塊＋名稱佔位。 */
function CatImage(props: { view: ParentView; size: number; testID: string; round?: boolean }): React.JSX.Element {
  const { view, size } = props;
  const appearance = view.displayAppearance as PetAppearance | undefined;
  const [uri, setUri] = useState<string | null>(null);
  const key = appearance ? appearanceKey(appearance) : '';
  useEffect(() => {
    let alive = true;
    setUri(null);
    if (!appearance) return undefined;
    const group = newComposeGroupId('cat-room');
    let settled = false;
    let p: Promise<string>;
    try {
      p = getAppearanceCardUri(key, appearance, group);
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(
      (u) => {
        settled = true;
        if (alive) setUri(u);
      },
      () => {
        settled = true;
        if (alive) setUri(null);
      },
    );
    return () => {
      alive = false;
      if (!settled) cancelComposeGroup(group);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const box = { width: size, height: size, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const, borderRadius: props.round ? size / 2 : 0 };
  if (uri === null) {
    const hex = appearance?.colorParams?.primaryHex ?? null;
    return (
      <View testID={props.testID} style={box}>
        <View style={{ width: size * 0.7, height: size * 0.7, borderRadius: size * 0.35, backgroundColor: hex ?? COLORS.disabledBg, opacity: 0.85 }} />
        {props.round ? null : <Text style={st.fallbackName}>{view.parent.name}</Text>}
      </View>
    );
  }
  return (
    <View testID={props.testID} style={box}>
      <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="contain" />
    </View>
  );
}

/** 0→1→0 循環動畫值（呼吸光圈／浮動 Zzz）。 */
function useLoop(durationMs: number): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: durationMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: durationMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, durationMs]);
  return v;
}

function SelectionRing({ size }: { size: number }): React.JSX.Element {
  const v = useLoop(900);
  return (
    <Animated.View
      testID="catroom-vfx-ring"
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: -size * 0.06,
        width: size * 0.9,
        height: size * 0.26,
        borderRadius: size * 0.45,
        backgroundColor: COLORS.pink,
        borderWidth: 5,
        borderColor: COLORS.pinkStrong,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }],
      }}
    />
  );
}

/** 暖金聚光燈光束：半透明漸層層疊 View（梯形近似，零新依賴）。 */
function Spotlight({ size }: { size: number }): React.JSX.Element {
  const layers = [
    { w: 1.5, h: 1.9, o: 0.1 },
    { w: 1.2, h: 1.6, o: 0.14 },
    { w: 0.9, h: 1.3, o: 0.18 },
  ];
  return (
    <View testID="catroom-spotlight" pointerEvents="none" style={{ position: 'absolute', bottom: 0, alignItems: 'center', justifyContent: 'flex-end', width: size * 1.5, height: size * 1.9 }}>
      {layers.map((l, i) => (
        <View
          key={i}
          style={{ position: 'absolute', bottom: 0, width: size * l.w, height: size * l.h, borderTopLeftRadius: size * l.w * 0.5, borderTopRightRadius: size * l.w * 0.5, borderBottomLeftRadius: size * 0.3, borderBottomRightRadius: size * 0.3, backgroundColor: SPOT_GOLD, opacity: l.o }}
        />
      ))}
    </View>
  );
}

function SleepZzz({ size }: { size: number }): React.JSX.Element {
  const v = useLoop(1400);
  return (
    <Animated.Image
      testID="catroom-vfx-zzz"
      source={VFX_ZZZ}
      style={{
        position: 'absolute',
        top: -size * 0.1,
        right: -size * 0.05,
        width: size * 0.34,
        height: size * 0.34,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }],
      }}
      resizeMode="contain"
    />
  );
}

export function CatRoomScreen(props: {
  role: CatRoomRole;
  /** 全部候選父母（可含兩種性別；貓屋依角色自行性別隔離）。 */
  views: readonly ParentView[];
  /** 中控台目前已選之該角色父母。 */
  currentParentId: string | null;
  /** 確認：回傳選定之 parentId（呼叫端以 swapParentsActions 回中控台）。 */
  onConfirm: (parentId: string) => void;
  /** 該貓與另一方是否為可配對；不可配對時確認鈕停用（與 Web isOffered 一致）。 */
  isOffered: (parentId: string) => boolean;
  /** 返回中控台，不變更既有選擇。 */
  onBack: () => void;
}): React.JSX.Element {
  const { role } = props;
  const [state, setState] = useState<CatRoomState>(() => createCatRoomState(role, props.views, props.currentParentId));
  const [menuOpen, setMenuOpen] = useState(false);
  const [stageW, setStageW] = useState(0);
  const [pick, setPick] = useState<PickState>(EMPTY_PICK_STATE);
  const [collapsed, setCollapsed] = useState(CAT_ROOM_DRAWER_DEFAULT_COLLAPSED);
  const lastTap = useRef<{ id: string; atMs: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (tapTimer.current !== null) clearTimeout(tapTimer.current);
    },
    [],
  );
  const view = useMemo(() => buildCatRoomView(state), [state]);
  const select = (id: string): void => setState((s) => selectCatInRoom(s, id));
  /** 單擊＝（稍候）放大檢視；雙擊＝選取／取消選取（打 ✓）。 */
  const tap = (id: string): void => {
    const now = Date.now();
    if (tapTimer.current !== null) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
    if (isDoubleTap(lastTap.current, id, now)) {
      lastTap.current = null;
      select(id);
      setPick((p) => togglePick(p, id));
      return;
    }
    lastTap.current = { id, atMs: now };
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      lastTap.current = null;
      select(id);
      setPick((p) => focusCat(p, id));
    }, DOUBLE_TAP_WINDOW_MS);
  };
  const focusedView = pick.focusedId === null ? null : (view.slots.find((sl) => sl.parentId === pick.focusedId)?.view ?? null);
  const pickedOffered = pick.pickedId !== null && props.isOffered(pick.pickedId);
  const catSize = stageW * 0.3;
  const info = view.infoCard;
  const male = role === 'father';

  return (
    <View
      testID="catroom-root"
      style={st.root}
      onLayout={(e) => setStageW(e.nativeEvent.layout.width)}
    >
      <Image source={male ? BG_FATHER : BG_MOTHER} style={st.bg} resizeMode="cover" />

      {/* 房內候選貓（百分比錨點） */}
      {stageW > 0
        ? view.slots.map((slot, slotIndex) => {
            const size = catSize * slot.anchor.scale;
            const isPicked = pick.pickedId === slot.parentId;
            return (
              <Pressable
                key={slot.parentId}
                testID={`catroom-cat-${slot.parentId}`}
                accessibilityRole="button"
                accessibilityState={{ selected: slot.selected }}
                onPress={() => tap(slot.parentId)}
                style={{
                  position: 'absolute',
                  left: `${slot.anchor.xPct}%`,
                  top: `${slot.anchor.yPct}%`,
                  width: size,
                  height: size,
                  marginLeft: -size / 2,
                  marginTop: -size,
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  zIndex: Math.round(slot.anchor.yPct) + (slot.selected ? 200 : 0),
                  opacity: 1,
                  transform: [{ scale: slot.selected ? 1.12 : 1 }],
                }}
              >
                {slot.showSelectionFx ? <Spotlight size={size} /> : null}
                {slot.showSelectionFx ? <SelectionRing size={size} /> : null}
                <BounceOnPick active={isPicked}>
                  <Breathing index={slotIndex}>
                    <View style={{ transform: [{ scaleX: slot.anchor.flipX ? -1 : 1 }] }}>
                      <CatImage view={slot.view} size={size} testID={`catroom-cat-image-${slot.parentId}`} />
                    </View>
                  </Breathing>
                </BounceOnPick>
                {slot.showSleepZzz ? <SleepZzz size={size} /> : null}
                <HeartBurst active={isPicked} size={size} testID={`catroom-burst-${slot.parentId}`} />
                {isPicked ? <Text testID={`catroom-pick-check-${slot.parentId}`} style={st.pickCheck}>✓</Text> : null}
              </Pressable>
            );
          })
        : null}

      {/* 頂部單行：← ＋中央品種下拉膠囊（不顯示「爸爸／媽媽貓屋」字樣） */}
      <View style={st.topRow}>
        <Pressable testID="catroom-back" accessibilityRole="button" accessibilityLabel="返回" onPress={props.onBack} style={st.iconBtn}>
          <Image source={ICO_BACK} style={st.iconImg} resizeMode="contain" />
        </Pressable>
      </View>

      {/* 品種膠囊與下拉 */}
      <View style={st.breedWrap}>
        <Pressable testID="catroom-breed-capsule" accessibilityRole="button" onPress={() => setMenuOpen((o) => !o)} style={st.breedCapsule}>
          <Image source={male ? ICO_MALE : ICO_FEMALE} style={st.gender} resizeMode="contain" />
          <Text style={st.small}>{view.breedCapsuleLabel}</Text>
          <Image source={ICO_DROPDOWN} style={st.dropdown} resizeMode="contain" />
        </Pressable>
        {menuOpen ? (
          <View testID="catroom-breed-menu" style={st.menu}>
            {view.breedOptions.map((o) => (
              <Pressable
                key={o.breedId}
                testID={`catroom-breed-${o.breedId}`}
                accessibilityRole="button"
                onPress={() => {
                  setState((s) => selectCatRoomBreed(s, o.breedId));
                  setMenuOpen(false);
                }}
                style={[st.menuItem, o.active ? { backgroundColor: COLORS.pink } : null]}
              >
                <Text style={st.small}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {/* 多房間箭頭 */}
      {view.showRoomNavArrows ? (
        <>
          <Pressable
            testID="catroom-prev"
            accessibilityRole="button"
            accessibilityLabel="上一間"
            disabled={!view.canGoPrev}
            onPress={() => setState((s) => changeCatRoomPage(s, -1))}
            style={[st.chevron, { left: 4 }, !view.canGoPrev ? { opacity: 0.35 } : null]}
          >
            <Image source={ICO_CHEVRON} style={st.chevronImg} resizeMode="contain" />
          </Pressable>
          <Pressable
            testID="catroom-next"
            accessibilityRole="button"
            accessibilityLabel="下一間"
            disabled={!view.canGoNext}
            onPress={() => setState((s) => changeCatRoomPage(s, 1))}
            style={[st.chevron, { right: 4 }, !view.canGoNext ? { opacity: 0.35 } : null]}
          >
            <Image source={ICO_CHEVRON} style={[st.chevronImg, { transform: [{ scaleX: -1 }] }]} resizeMode="contain" />
          </Pressable>
        </>
      ) : null}

      {/* 多房間點點（單房不顯示） */}
      {view.showRoomPagination ? (
        <View testID="catroom-pagination" style={st.dots} pointerEvents="none">
          {view.pageDots.map((d) => (
            <View key={d.index} testID={`catroom-dot-${d.index}`} style={[st.dot, d.active ? st.dotOn : null]} />
          ))}
        </View>
      ) : null}

      {/* 底部：5 頭像列＋抽屜資訊卡 */}
      <View style={st.bottom}>
        <View style={st.avatarRow} testID="catroom-avatars">
          {view.slots.map((slot) => (
            <Pressable
              key={slot.parentId}
              testID={`catroom-avatar-${slot.parentId}`}
              accessibilityRole="button"
              accessibilityState={{ selected: slot.selected }}
              onPress={() => tap(slot.parentId)}
              style={[st.avatar, slot.selected ? st.avatarOn : null]}
            >
              <CatImage view={slot.view} size={48} round testID={`catroom-avatar-image-${slot.parentId}`} />
              {pick.pickedId === slot.parentId ? <Image testID={`catroom-avatar-check-${slot.parentId}`} source={ICO_CHECK} style={st.avatarCheck} resizeMode="contain" /> : null}
            </Pressable>
          ))}
        </View>
        <View style={[st.drawer, collapsed ? st.drawerCollapsed : null]} testID="catroom-drawer">
          <Pressable
            testID="catroom-drawer-toggle"
            accessibilityRole="button"
            accessibilityLabel={collapsed ? '展開' : '收合'}
            onPress={() => setCollapsed((c) => !c)}
            style={st.toggleBtn}
          >
            <Text style={st.toggleText}>{collapsed ? '▴' : '▾'}</Text>
          </Pressable>
          {collapsed ? null : info ? (
            <>
              <View style={st.infoHead}>
                <Image source={male ? ICO_MALE : ICO_FEMALE} style={st.gender} resizeMode="contain" />
                <Text style={st.small}>{info.roleLabel}</Text>
              </View>
              <Text testID="catroom-info-name" style={st.infoName}>
                {info.name}　{info.breedLabel}
              </Text>
              <ScrollView testID="catroom-tags-scroll" style={st.tagScroll} contentContainerStyle={st.tagRow} nestedScrollEnabled>
                {info.summaryTagLabels.map((label) => (
                  <View key={label} style={st.tag}>
                    <Text style={st.tagText}>{label}</Text>
                  </View>
                ))}
                {info.hasPlaceholderWarning ? (
                  <View testID="catroom-warning" style={{ width: '100%' }}>
                    {info.placeholderWarnings.map((w) => (
                      <Text key={`${w.code}-${w.field}`} style={st.warning}>
                        {w.message}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </ScrollView>
            </>
          ) : (
            <Text testID="catroom-empty" style={st.small}>
              這個品種目前沒有貓咪
            </Text>
          )}
        </View>
      </View>

      {/* 雙擊選中且可配對：右下角小型「就選牠 →」（取代原確認大按鈕） */}
      {pickedOffered ? (
        <Pressable
          testID="catroom-confirm"
          accessibilityRole="button"
          onPress={() => props.onConfirm(pick.pickedId as string)}
          style={[st.goBtn, { bottom: (collapsed ? 40 : DRAWER_HEIGHT) + 78 }]}
        >
          <Image source={ICO_PAW} style={{ width: 18, height: 18, marginRight: 4 }} resizeMode="contain" />
          <Text style={st.confirmText}>{male ? '就選牠當爸爸 →' : '就選牠當媽媽 →'}</Text>
        </Pressable>
      ) : null}

      {/* 單擊：拉到畫面中央放大檢視（附極簡 ♡ 選這隻／取消） */}
      {focusedView !== null && pick.focusedId !== null ? (
        <View testID="catroom-focus" style={st.backdrop}>
          <View style={st.focusCard}>
            <CatImage view={focusedView} size={Math.max(stageW * 0.5, 120)} testID="catroom-focus-img" />
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Pressable
                testID="btn-focus-pick"
                accessibilityRole="button"
                disabled={!props.isOffered(pick.focusedId)}
                accessibilityState={{ disabled: !props.isOffered(pick.focusedId) }}
                onPress={() => {
                  if (pick.focusedId !== null && props.isOffered(pick.focusedId)) props.onConfirm(pick.focusedId);
                }}
                style={[st.primaryBtn, { marginRight: 8 }, !props.isOffered(pick.focusedId) ? { opacity: 0.4 } : null]}
              >
                <Image source={ICO_HEART} style={{ width: 16, height: 16, marginRight: 4 }} resizeMode="contain" />
                <Text style={st.confirmText}>選這隻</Text>
              </Pressable>
              <Pressable testID="btn-focus-cancel" accessibilityRole="button" onPress={() => setPick((p) => cancelFocus(p))} style={st.secondaryBtn}>
                <Text style={st.confirmText}>取消</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { width: '100%', aspectRatio: CAT_ROOM_BASE_ASPECT.width / CAT_ROOM_BASE_ASPECT.height, borderRadius: 14, overflow: 'hidden', backgroundColor: COLORS.paper },
  bg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  topRow: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', zIndex: 320 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: DRAWER_BG, alignItems: 'center', justifyContent: 'center' },
  iconImg: { width: 28, height: 28 },
  small: { fontFamily: FONT, fontSize: 13, color: COLORS.text },
  dots: { position: 'absolute', left: 0, right: 0, bottom: DRAWER_HEIGHT + 78, flexDirection: 'row', justifyContent: 'center', zIndex: 300 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF', opacity: 0.6, marginHorizontal: 3 },
  dotOn: { backgroundColor: COLORS.pinkStrong, opacity: 1 },
  tagScroll: { flex: 1, marginTop: 4, marginRight: 4 },
  breedWrap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center', zIndex: 310 },
  breedCapsule: { flexDirection: 'row', alignItems: 'center', backgroundColor: DRAWER_BG, borderRadius: 999, paddingHorizontal: 14, minHeight: 40 },
  dropdown: { width: 18, height: 18, marginLeft: 6 },
  menu: { marginTop: 4, backgroundColor: DRAWER_BG, borderRadius: 16, padding: 6, minWidth: 180 },
  menuItem: { minHeight: 40, borderRadius: 12, paddingHorizontal: 10, justifyContent: 'center' },
  chevron: { position: 'absolute', top: '45%', width: 44, height: 44, borderRadius: 22, backgroundColor: DRAWER_BG, alignItems: 'center', justifyContent: 'center', zIndex: 300 },
  chevronImg: { width: 28, height: 28 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingBottom: 8, zIndex: 300 },
  avatarRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 6 },
  avatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: DRAWER_BG, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  avatarOn: { borderColor: COLORS.pinkStrong, borderWidth: 4, backgroundColor: COLORS.pink },
  drawer: { backgroundColor: DRAWER_BG, borderRadius: 24, padding: 12, height: DRAWER_HEIGHT },
  infoHead: { flexDirection: 'row', alignItems: 'center' },
  gender: { width: 20, height: 20, marginRight: 4 },
  infoName: { fontFamily: FONT, fontSize: 18, fontWeight: '700', color: COLORS.text, marginTop: 2 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 4 },
  tag: { backgroundColor: COLORS.butter, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 4, marginBottom: 2 },
  tagText: { fontFamily: FONT, fontSize: 12, color: COLORS.text },
  warning: { fontFamily: FONT, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  drawerCollapsed: { height: 40, paddingVertical: 4 },
  toggleBtn: { position: 'absolute', top: 4, right: 8, minWidth: 40, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.pink, alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  toggleText: { fontFamily: FONT, fontSize: 14, color: COLORS.text },
  pickCheck: { position: 'absolute', top: 0, right: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.pinkStrong, color: '#FFFFFF', textAlign: 'center', lineHeight: 26, fontSize: 16, fontWeight: '700', overflow: 'hidden' },
  avatarCheck: { position: 'absolute', right: -4, bottom: -4, width: 20, height: 20 },
  goBtn: { position: 'absolute', right: 12, height: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: CONFIRM_BG, zIndex: 330 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', zIndex: 340 },
  focusCard: { backgroundColor: DRAWER_BG, borderRadius: 24, padding: 14, alignItems: 'center', borderWidth: 3, borderColor: COLORS.pink },
  primaryBtn: { minHeight: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: CONFIRM_BG },
  secondaryBtn: { minHeight: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: CONFIRM_BG, backgroundColor: '#FFFFFF' },
  confirmText: { fontFamily: FONT, fontSize: 15, fontWeight: '700', color: COLORS.text },
  fallbackName: { fontFamily: FONT, fontSize: 11, color: COLORS.text, position: 'absolute', bottom: 0 },
});
