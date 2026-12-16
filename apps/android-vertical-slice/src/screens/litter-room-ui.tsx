/**
 * SCR-ADOPT-03 暖暖育兒房與 MOD-ADOPT-04 成為我的伴伴命名彈窗（Android，#202）。
 * 取代第一版卡片式 LitterScreen／ViewKittenScreen／NamingScreen。UI 不解讀基因型、不計算遺傳：
 * 文字與選取邏輯全部來自 view-model/litter-room.ts、naming.ts。站位為百分比錨點。
 * 資產以 Metro 靜態 require（路徑須與 LITTER_ROOM_ASSET_PATHS／assets/scene/manifest.json 一致）。
 * VFX-01／03／04 以 RN Animated＋既有圖示呈現（無 PNG）；VFX-02 為 vfx_02_sleep_zzz.png。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { KittenView, LitterView, ParentView, R1LitterStatus } from '@shinuan/adoption-flow';
import { cancelComposeGroup, getAppearanceCardUri, isComposeCancelled, newComposeGroupId } from '../compose/compose-service';
import { CARDS_SHOWN } from '../perf/card-shown-tracker';
import {
  LITTER_ROOM_BASE_ASPECT,
  LITTER_ROOM_PARENT_ANCHORS,
  buildLitterRoomView,
  createLitterRoomState,
  selectLitterKitten,
  type LitterRoomState,
} from '../view-model/litter-room';
import { PET_NAME_MAX_LENGTH_HINT, getPetNameErrorMessage, pickNextRandomPetName } from '../view-model/naming';
import { ABANDON_CONFIRM_TEXT, SIBLING_NOTICE_TEXT } from '../view-model/r1';
import {
  ABANDON_ROOM_TEXT,
  DOUBLE_TAP_WINDOW_MS,
  EMPTY_PICK_STATE,
  LITTER_DRAWER_DEFAULT_COLLAPSED,
  backDialogKind,
  cancelFocus,
  confirmFocus,
  findNextDecision,
  focusCat,
  isDoubleTap,
  raisedAnchorOf,
  togglePick,
  type PickState,
} from '../view-model/adoption-ux';
import { BounceOnPick, Breathing, HeartBurst } from './motion';
import { useReduceMotion } from '../platform/reduce-motion';
import { useCardUri } from './hooks';
import { COLORS } from './ui';

const FONT = 'jf-openhuninn';

const BG_LITTER = require('../../../../assets/scene/backgrounds/room_bg__litter_room.png');
const ICO_BACK = require('../../../../assets/scene/adoption-icons/ico_01_back_arrow.png');
const ICO_MALE = require('../../../../assets/scene/adoption-icons/ico_04a_gender_male.png');
const ICO_FEMALE = require('../../../../assets/scene/adoption-icons/ico_04b_gender_female.png');
const ICO_CHECK = require('../../../../assets/scene/adoption-icons/ico_05_selected_check.png');
const ICO_PAW = require('../../../../assets/scene/adoption-icons/ico_06_cat_paw.png');
const ICO_HEART = require('../../../../assets/scene/adoption-icons/ico_07_double_heart.png');
const ICO_SPARKLE = require('../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png');
const ICO_CROWN = require('../../../../assets/scene/adoption-icons/ico_10_easter_egg_crown.png');
const ICO_DICE = require('../../../../assets/scene/adoption-icons/ico_11_random_dice.png');
const VFX_ZZZ = require('../../../../assets/scene/adoption-icons/vfx_02_sleep_zzz.png');

const DRAWER_BG = '#FBF4EA';
const CONFIRM_BG = '#E8A6A0';
const SPOT_GOLD = '#FFD98A';
const DRAWER_HEIGHT = 190;

function appearanceKey(appearance: unknown): string {
  const str = JSON.stringify(appearance);
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** 7 層靜態快照（256px；沿用卡片合成管線）。 */
function KittenImage({ view, size, round, testID }: { view: KittenView; size: number; round?: boolean; testID: string }): React.JSX.Element {
  const img = useCardUri(view);
  const id = view.kitten.kittenId;
  const [loadFailed, setLoadFailed] = useState(false);
  const failed = img.status === 'error' || loadFailed;
  return (
    <View
      testID={testID}
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: round ? size / 2 : 0 },
        failed ? FALLBACK_BOX : null,
      ]}
    >
      {failed ? (
        <Text style={st.small} testID={`${testID}-fallback`}>
          圖片載入失敗
        </Text>
      ) : img.status === 'ok' ? (
        <Image
          source={{ uri: img.value }}
          style={{ width: size, height: size }}
          resizeMode="contain"
          onLoad={() => CARDS_SHOWN.markLoaded(id)}
          onError={() => {
            CARDS_SHOWN.markError(id);
            setLoadFailed(true);
          }}
        />
      ) : (
        <Text style={st.small}>上色中…</Text>
      )}
    </View>
  );
}

/** 圖片載入失敗的降級佔位框（有邊框與底色，不留空白）。 */
const FALLBACK_BOX = { borderWidth: 2, borderColor: '#E3C9A8', borderStyle: 'dashed', backgroundColor: '#FBF4EA' } as const;

/** 背景陪伴父母（靜態、不可選）。 */
function ParentImage({ view, size, testID }: { view: ParentView | undefined; size: number; testID: string }): React.JSX.Element {
  const appearance = view?.displayAppearance as Parameters<typeof getAppearanceCardUri>[1] | undefined;
  const key = appearance ? appearanceKey(appearance) : '';
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setUri(null);
    setFailed(false);
    if (!appearance) return undefined;
    const group = newComposeGroupId('litter-room');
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
      (e: unknown) => {
        settled = true;
        if (alive && !isComposeCancelled(e)) setFailed(true);
      },
    );
    return () => {
      alive = false;
      if (!settled) cancelComposeGroup(group);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const showFallback = failed && uri === null;
  return (
    <View
      testID={testID}
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
        showFallback ? [FALLBACK_BOX, { borderRadius: 12 }] : null,
      ]}
    >
      {uri !== null ? (
        <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="contain" onError={() => { setUri(null); setFailed(true); }} />
      ) : (
        <Text style={st.small} testID={showFallback ? `${testID}-fallback` : undefined}>
          {showFallback ? `${view?.parent.name ?? ''}（圖片載入失敗）` : (view?.parent.name ?? '')}
        </Text>
      )}
    </View>
  );
}

function useLoop(durationMs: number): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    // 減少動態：不跑循環，停在靜態值（Web prefers-reduced-motion 同等降級）
    if (reduce) { v.setValue(1); return undefined; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: durationMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: durationMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, durationMs, reduce]);
  return v;
}

function SelectionRing({ size, testID }: { size: number; testID: string }): React.JSX.Element {
  const v = useLoop(900);
  return (
    <Animated.View
      testID={testID}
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

/** VFX-01 暖金聚光燈光束（半透明層疊 View 近似，零新依賴）。 */
function Spotlight({ size, testID }: { size: number; testID: string }): React.JSX.Element {
  const layers = [
    { w: 1.5, h: 1.9, o: 0.1 },
    { w: 1.2, h: 1.6, o: 0.14 },
    { w: 0.9, h: 1.3, o: 0.18 },
  ];
  return (
    <View testID={testID} pointerEvents="none" style={{ position: 'absolute', bottom: 0, alignItems: 'center', justifyContent: 'flex-end', width: size * 1.5, height: size * 1.9 }}>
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
      testID="litter-parent-zzz"
      source={VFX_ZZZ}
      style={{ position: 'absolute', top: -size * 0.1, right: -size * 0.05, width: size * 0.34, height: size * 0.34, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}
      resizeMode="contain"
    />
  );
}

/** VFX-04 彩蛋慶祝：金色星星／愛心上飄。 */
function EggParticles({ size }: { size: number }): React.JSX.Element {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    // 減少動態：粒子靜止顯示於初始位置（不上飄、不循環）
    if (reduce) { v.setValue(0.2); return undefined; }
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [v, reduce]);
  const items = [
    { src: ICO_SPARKLE, left: -0.1 },
    { src: ICO_HEART, left: 0.35 },
    { src: ICO_SPARKLE, left: 0.8 },
  ];
  return (
    <View testID="vfx-egg-particles" pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: size, height: size }}>
      {items.map((it, i) => (
        <Animated.Image
          key={i}
          source={it.src}
          style={{
            position: 'absolute',
            left: size * it.left,
            top: size * 0.3,
            width: size * 0.26,
            height: size * 0.26,
            opacity: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * (0.4 + i * 0.1)] }) }],
          }}
          resizeMode="contain"
        />
      ))}
    </View>
  );
}

/** VFX-03 誕生過場：暖光＋手繪貓爪印；時長由 App 決定。 */
export function BirthTransition({ durationMs, onDone }: { durationMs: number; onDone: () => void }): React.JSX.Element {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    // 減少動態：不做淡入淡出動畫，靜態顯示後依（已縮短的）時長結束
    if (reduce) v.setValue(0.5);
    else Animated.timing(v, { toValue: 1, duration: durationMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }).start();
    const t = setTimeout(onDone, durationMs);
    return () => clearTimeout(t);
  }, [v, durationMs, onDone, reduce]);
  const opacity = v.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 1, 1, 0] });
  return (
    <Animated.View testID="vfx-birth-transition" pointerEvents="none" style={[st.birth, { opacity }]}>
      <View style={st.birthGlow} />
      {[0, 1, 2].map((i) => (
        <Image key={i} source={ICO_PAW} style={{ position: 'absolute', width: 56, height: 56, left: `${22 + i * 22}%`, top: `${58 - i * 14}%`, transform: [{ rotate: `${-18 + i * 18}deg` }] }} resizeMode="contain" />
      ))}
    </Animated.View>
  );
}

export interface LitterRoomScreenProps {
  readonly litter: LitterView;
  readonly parentViews: readonly ParentView[] | undefined;
  readonly kittens: readonly KittenView[];
  readonly status: R1LitterStatus | null;
  /** 命名返回時之底層（流程步驟為 VIEW_KITTEN 回房時預先選定之小貓）。 */
  readonly preferredKittenId: string | null;
  /** 放棄確認後離開育兒房（清存檔、回「拾起你我緣分」）。 */
  readonly onAbandon: () => void;
  /** 帶牠回家／選牠當伴伴。 */
  readonly onAdopt: (kittenId: string) => void;
  /** 「尋找下一段緣分」（次數 > 0 或測試無上限才會呼叫）。 */
  readonly onFindNext: () => void;
  /** 命名彈窗或確認框（疊在房間上方）。 */
  readonly modal?: React.ReactNode;
  /** VFX-03 過場節點（有值時疊在最上層）。 */
  readonly intro?: React.ReactNode;
}

type BackDialog = 'none' | 'abandon' | 'chosen';

/** #254 Stage 3：極簡暖暖育兒房（與 Web 對齊）：單擊中央放大檢視、雙擊選取 ✓、白框可收合（預設收合）、右下「帶牠回家 →」。 */
export function LitterRoomScreen({ litter, parentViews, kittens, status, preferredKittenId, onAbandon, onAdopt, onFindNext, modal, intro }: LitterRoomScreenProps): React.JSX.Element {
  const [state, setState] = useState<LitterRoomState>(() => createLitterRoomState(kittens, preferredKittenId));
  const [pick, setPick] = useState<PickState>(() => (preferredKittenId !== null && kittens.some((k) => k.kitten.kittenId === preferredKittenId) ? { focusedId: null, pickedId: preferredKittenId } : EMPTY_PICK_STATE));
  const [collapsed, setCollapsed] = useState(LITTER_DRAWER_DEFAULT_COLLAPSED);
  const [dialog, setDialog] = useState<BackDialog>('none');
  const [notice, setNotice] = useState<string | null>(null);
  const [stageW, setStageW] = useState(0);
  const lastTap = useRef<{ id: string; atMs: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (tapTimer.current !== null) clearTimeout(tapTimer.current);
    },
    [],
  );
  const view = useMemo(() => buildLitterRoomView(state, kittens, status), [state, kittens, status]);
  const info = view.infoCard;
  const select = (id: string): void => setState((s) => selectLitterKitten(s, kittens, id));
  const fatherView = parentViews?.find((p) => p.parent.parentId === litter.fatherParentId);
  const motherView = parentViews?.find((p) => p.parent.parentId === litter.motherParentId);
  const celebration = view.celebration;
  const [bannerVisible, setBannerVisible] = useState(true);
  useEffect(() => {
    setBannerVisible(true);
    if (celebration === null) return undefined;
    const t = setTimeout(() => setBannerVisible(false), 4000);
    return () => clearTimeout(t);
  }, [celebration?.kittenId]);
  const base = stageW * 0.4;
  const byId = (id: string | null): KittenView | null => (id === null ? null : (kittens.find((k) => k.kitten.kittenId === id) ?? null));
  const focused = byId(pick.focusedId);
  const picked = byId(pick.pickedId);

  /** 單擊＝（稍候）放大檢視；雙擊＝選取／取消選取。 */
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

  const onBackPress = (): void => {
    setNotice(null);
    setDialog(backDialogKind(pick));
  };
  const onFindNextPress = (): void => {
    const d = findNextDecision(status);
    if (d.kind === 'blocked') {
      setNotice(d.message);
      return;
    }
    setDialog('none');
    onFindNext();
  };

  return (
    <View testID="screen-litter-room" accessibilityLabel="SCR-ADOPT-03" style={st.root} onLayout={(e) => setStageW(e.nativeEvent.layout.width)}>
      <Image testID="litter-bg" source={BG_LITTER} style={st.bg} resizeMode="cover" />

      {stageW > 0
        ? LITTER_ROOM_PARENT_ANCHORS.map((a) => {
            const size = base * a.scale;
            return (
              <View
                key={a.role}
                testID={`litter-parent-${a.role}`}
                pointerEvents="none"
                style={{ position: 'absolute', left: `${a.xPct}%`, top: `${a.yPct}%`, width: size, height: size, marginLeft: -size / 2, marginTop: -size, alignItems: 'center', justifyContent: 'flex-end', zIndex: 1 }}
              >
                <View style={{ transform: [{ scaleX: a.flipX ? -1 : 1 }] }}>
                  <ParentImage view={a.role === 'father' ? fatherView : motherView} size={size} testID={`litter-parent-img-${a.role}`} />
                </View>
                {a.hasSleepZzz ? <SleepZzz size={size} /> : null}
              </View>
            );
          })
        : null}

      {stageW > 0
        ? view.slots.map((s, i) => {
            const anchor = raisedAnchorOf(i);
            const size = base * anchor.scale;
            const idx = s.view.kitten.kittenIndex;
            const isPicked = pick.pickedId === s.kittenId;
            return (
              <Pressable
                key={s.kittenId}
                testID={`litter-cat-${idx}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isPicked }}
                onPress={() => tap(s.kittenId)}
                style={{
                  position: 'absolute',
                  left: `${anchor.xPct}%`,
                  top: `${anchor.yPct}%`,
                  width: size,
                  height: size,
                  marginLeft: -size / 2,
                  marginTop: -size,
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  zIndex: Math.round(anchor.yPct) + (isPicked ? 200 : 0),
                }}
              >
                {isPicked ? <SelectionRing size={size} testID={`litter-ring-${idx}`} /> : null}
                <BounceOnPick active={isPicked}>
                  <Breathing index={i}>
                    <View style={{ transform: [{ scaleX: s.anchor.flipX ? -1 : 1 }] }}>
                      <KittenImage view={s.view} size={size} testID={`litter-catimg-${idx}`} />
                    </View>
                  </Breathing>
                </BounceOnPick>
                {isPicked ? <Image testID={`litter-check-${idx}`} source={ICO_CHECK} style={{ position: 'absolute', top: size * 0.02, right: size * 0.08, width: size * 0.26, height: size * 0.26 }} resizeMode="contain" /> : null}
                <HeartBurst active={isPicked} size={size} testID={`litter-burst-${idx}`} />
                {celebration !== null && celebration.kittenId === s.kittenId ? <EggParticles size={size} /> : null}
              </Pressable>
            );
          })
        : null}

      {/* 頂部列：左上 ← ＋標題 */}
      <View style={st.topRow}>
        <Pressable testID="litter-back" accessibilityRole="button" accessibilityLabel="返回" onPress={onBackPress} style={st.iconBtn}>
          <Image source={ICO_BACK} style={st.iconImg} resizeMode="contain" />
        </Pressable>
        <View style={st.titleBox}>
          <Text testID="litter-title" style={st.title}>
            {view.title}
          </Text>
        </View>
        <View style={{ width: 44 }} />
      </View>

      {celebration !== null && bannerVisible ? (
        <View testID="litter-egg-banner" accessibilityRole="alert" style={st.eggBanner}>
          <Image source={ICO_CROWN} style={st.crown} resizeMode="contain" />
          <Text style={st.eggText}>{celebration.text}</Text>
        </View>
      ) : null}

      {/* 右下：有選定時浮出「帶牠回家 →」 */}
      {picked !== null ? (
        <Pressable
          testID="btn-take-home"
          accessibilityRole="button"
          onPress={() => onAdopt(picked.kitten.kittenId)}
          style={[st.takeHome, { bottom: collapsed ? 84 : DRAWER_HEIGHT + 84 }]}
        >
          <Text style={st.btnText}>帶牠回家 →</Text>
        </Pressable>
      ) : null}

      {/* 底部：頭像列＋可收合白框（右上角收合鈕；預設收合） */}
      <View style={st.bottom}>
        <View style={collapsed ? st.panelCollapsed : st.drawerWrap} testID="litter-drawer">
          <Pressable
            testID="litter-drawer-toggle"
            accessibilityRole="button"
            accessibilityLabel={collapsed ? '展開' : '收合'}
            onPress={() => setCollapsed((c) => !c)}
            style={st.toggleBtn}
          >
            <Text style={st.toggleText}>{collapsed ? '▴' : '▾'}</Text>
          </Pressable>
          <View style={st.avatarRow} testID="litter-avatars">
            {view.avatarRow.map((a, i) => {
              if (a === null) return <View key={`empty-${i}`} style={st.avatarEmpty} />;
              const kv = kittens.find((k) => k.kitten.kittenId === a.kittenId)!;
              const isPicked = pick.pickedId === a.kittenId;
              return (
                <Pressable
                  key={a.kittenId}
                  testID={`litter-avatar-${kv.kitten.kittenIndex}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPicked }}
                  onPress={() => tap(a.kittenId)}
                  style={[st.avatar, isPicked ? st.avatarOn : null]}
                >
                  <KittenImage view={kv} size={48} round testID={`litter-avimg-${kv.kitten.kittenIndex}`} />
                  {isPicked ? <Image testID={`litter-avatar-check-${kv.kitten.kittenIndex}`} source={ICO_CHECK} style={st.avatarCheck} resizeMode="contain" /> : null}
                  {a.isEasterEgg ? <Image testID={`litter-avatar-crown-${kv.kitten.kittenIndex}`} source={ICO_CROWN} style={st.avatarCrown} resizeMode="contain" /> : null}
                </Pressable>
              );
            })}
          </View>
          {!collapsed ? (
            info !== null ? (
              <View style={{ height: DRAWER_HEIGHT - 80 }}>
                <View style={st.infoHead} testID="litter-info">
                  <Image source={info.card.genderLabel.includes('女') ? ICO_FEMALE : ICO_MALE} style={st.gender} resizeMode="contain" />
                  <Text testID="litter-info-gender" style={st.small}>
                    {info.card.genderLabel}
                  </Text>
                  <Text testID="litter-info-title" style={st.infoName}>
                    {' '}
                    {info.card.title}
                  </Text>
                  {info.isEasterEgg ? (
                    <View testID="litter-info-egg" style={[st.pill, { backgroundColor: COLORS.butter }]}>
                      <Image source={ICO_CROWN} style={st.crown} resizeMode="contain" />
                      <Text style={st.tagText}>招財彩蛋</Text>
                    </View>
                  ) : null}
                  {info.quirkLabel !== null ? (
                    <View testID="litter-info-quirk" style={[st.pill, { backgroundColor: COLORS.pink }]}>
                      <Text style={st.tagText}>{info.quirkLabel}</Text>
                    </View>
                  ) : null}
                </View>
                <ScrollView testID="summary-tags" style={st.tagScroll} contentContainerStyle={st.tagRow} nestedScrollEnabled>
                  {info.card.summaryLabels.map((l, i) => (
                    <View key={`${l}-${i}`} style={st.tag}>
                      <Text style={st.tagText}>{l}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <Text testID="litter-empty" style={st.small}>
                這胎沒有小貓
              </Text>
            )
          ) : null}
        </View>
      </View>

      {/* 單擊：拉到畫面中央放大檢視（附極簡 ♡ 選這隻／取消） */}
      {focused !== null ? (
        <View testID="litter-focus" style={st.backdrop}>
          <View style={st.focusCard}>
            <Spotlight size={Math.max(stageW * 0.5, 120)} testID="litter-focus-beam" />
            <KittenImage view={focused} size={Math.max(stageW * 0.5, 120)} testID="litter-focus-img" />
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Pressable testID="btn-focus-pick" accessibilityRole="button" onPress={() => setPick((p) => confirmFocus(p))} style={[st.primaryBtn, { marginRight: 8 }]}>
                <Text style={st.btnText}>♡ 選這隻</Text>
              </Pressable>
              <Pressable testID="btn-focus-cancel" accessibilityRole="button" onPress={() => setPick((p) => cancelFocus(p))} style={st.secondaryBtn}>
                <Text style={st.btnText}>取消</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* 左上 ←：未選定＝放棄確認；已選定＝選牠當伴伴／尋找下一段緣分 */}
      {dialog === 'abandon' ? (
        <Backdrop testID="litter-abandon-backdrop">
          <View style={st.modal} testID="litter-abandon">
            <Text style={st.modalText} testID="litter-abandon-message">
              {ABANDON_ROOM_TEXT}
            </Text>
            <Pressable testID="litter-abandon-confirm" accessibilityRole="button" onPress={() => { setDialog('none'); onAbandon(); }} style={st.primaryBtnFull}>
              <Text style={st.btnText}>確定離開</Text>
            </Pressable>
            <Pressable testID="litter-abandon-cancel" accessibilityRole="button" onPress={() => setDialog('none')} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
              <Text style={st.btnText}>再看看</Text>
            </Pressable>
          </View>
        </Backdrop>
      ) : null}
      {dialog === 'chosen' && picked !== null ? (
        <Backdrop testID="litter-chosen-backdrop">
          <View style={st.modal} testID="litter-chosen">
            <View style={{ alignItems: 'center', marginBottom: 8 }}>
              <KittenImage view={picked} size={96} round testID="litter-chosen-img" />
            </View>
            <Pressable testID="litter-chosen-adopt" accessibilityRole="button" onPress={() => { setDialog('none'); onAdopt(picked.kitten.kittenId); }} style={st.primaryBtnFull}>
              <Text style={st.btnText}>選牠當伴伴</Text>
            </Pressable>
            <Pressable testID="litter-chosen-next" accessibilityRole="button" onPress={onFindNextPress} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
              <Text style={st.btnText}>尋找下一段緣分</Text>
            </Pressable>
            {notice !== null ? (
              <Text testID="litter-chosen-notice" accessibilityRole="alert" style={st.errorText}>
                {notice}
              </Text>
            ) : null}
            <Pressable testID="litter-chosen-cancel" accessibilityRole="button" onPress={() => { setNotice(null); setDialog('none'); }} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
              <Text style={st.btnText}>再想想</Text>
            </Pressable>
          </View>
        </Backdrop>
      ) : null}
      {modal}
      {intro}
    </View>
  );
}

/** 疊在房間上的繪本風對話框外殼（半透明暖色遮罩）。 */
function Backdrop({ testID, children }: { testID: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <View testID={testID} style={st.backdrop}>
      {children}
    </View>
  );
}

/** R1 放棄確認（繪本風）：文案取自 ABANDON_CONFIRM_TEXT。 */
export function LitterAbandonDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }): React.JSX.Element {
  return (
    <Backdrop testID="abandon-confirm-backdrop">
      <View style={st.modal} testID="abandon-confirm">
        <Text style={st.modalText} testID="abandon-confirm-message">
          {ABANDON_CONFIRM_TEXT}
        </Text>
        <Pressable testID="abandon-confirm-confirm" accessibilityRole="button" onPress={onConfirm} style={st.primaryBtnFull}>
          <Text style={st.btnText}>確定尋找下一段緣分</Text>
        </Pressable>
        <Pressable testID="abandon-confirm-cancel" accessibilityRole="button" onPress={onCancel} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
          <Text style={st.btnText}>先留著這胎</Text>
        </Pressable>
      </View>
    </Backdrop>
  );
}

/** 確認放棄後的雙選項：同對爸媽再生一胎／返回拾起你我緣分換爸媽。 */
export function NextLitterOptions({ onRedraw, onBackToHub, onCancel }: { onRedraw: (() => void) | null; onBackToHub: () => void; onCancel: () => void }): React.JSX.Element {
  return (
    <Backdrop testID="next-options-backdrop">
      <View style={st.modal} testID="next-options">
        <Text style={st.modalText}>要怎麼尋找下一段緣分呢？</Text>
        {onRedraw !== null ? (
          <Pressable testID="next-option-redraw" accessibilityRole="button" onPress={onRedraw} style={st.primaryBtnFull}>
            <Text style={st.btnText}>同對爸媽再生一胎</Text>
          </Pressable>
        ) : null}
        <Pressable testID="next-option-hub" accessibilityRole="button" onPress={onBackToHub} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
          <Text style={st.btnText}>返回拾起你我緣分換爸媽</Text>
        </Pressable>
        <Pressable testID="next-option-cancel" accessibilityRole="button" onPress={onCancel} style={[st.secondaryBtnFull, { marginTop: 8 }]}>
          <Text style={st.btnText}>先留著這胎</Text>
        </Pressable>
      </View>
    </Backdrop>
  );
}

export interface NamingModalProps {
  readonly kitten: KittenView;
  readonly name: string;
  readonly error: string | null;
  readonly showSibling: boolean;
  readonly onName: (v: string) => void;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
}

/** MOD-ADOPT-04：疊在育兒房上的繪本風命名彈窗；0 字元／超過上限於前端阻擋送出。 */
export function NamingModal({ kitten, name, error, showSibling, onName, onBack, onConfirm }: NamingModalProps): React.JSX.Element {
  const [diceIndex, setDiceIndex] = useState(0);
  const [tried, setTried] = useState(false);
  const lengthError = getPetNameErrorMessage(name);
  const shown = error ?? (tried ? lengthError : null);
  const isFemale = kitten.kitten.genetics.gender === 'female';
  return (
    <Backdrop testID="naming-modal-backdrop">
      <View style={st.modal} testID="naming-modal" accessibilityLabel="MOD-ADOPT-04">
        <Text style={st.modalTitle} testID="naming-title">
          成為我的伴伴 ♥
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }} testID="naming-preview">
          <KittenImage view={kitten} size={72} round testID="naming-avatar" />
          <Image source={isFemale ? ICO_FEMALE : ICO_MALE} style={[st.gender, { marginLeft: 8 }]} resizeMode="contain" />
          <Text style={st.small} testID="naming-gender">
            {isFemale ? '♀ 女寶' : '♂ 男寶'}
          </Text>
        </View>
        {showSibling ? (
          <Text style={st.caption} testID="sibling-notice">
            {SIBLING_NOTICE_TEXT}
          </Text>
        ) : null}
        <Text style={st.caption}>名字（{PET_NAME_MAX_LENGTH_HINT}）</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TextInput testID="input-name" value={name} onChangeText={onName} placeholder="幫牠取個名字" style={st.input} />
          <Pressable
            testID="btn-random-name"
            accessibilityRole="button"
            onPress={() => {
              onName(pickNextRandomPetName(name, diceIndex));
              setDiceIndex((i) => i + 7);
              setTried(false);
            }}
            style={[st.secondaryBtn, { marginLeft: 6 }]}
          >
            <Image source={ICO_DICE} style={st.gender} resizeMode="contain" />
            <Text style={st.btnText}>隨機取名 🎲</Text>
          </Pressable>
        </View>
        {shown !== null ? (
          <Text testID="naming-error" accessibilityRole="alert" style={st.errorText}>
            {shown}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', marginTop: 10 }}>
          <Pressable testID="btn-naming-back" accessibilityRole="button" onPress={onBack} style={[st.secondaryBtn, { flex: 1, marginRight: 6 }]}>
            <Text style={st.btnText}>先再看看</Text>
          </Pressable>
          <Pressable
            testID="btn-confirm-name"
            accessibilityRole="button"
            onPress={() => {
              setTried(true);
              if (lengthError !== null) return;
              onConfirm();
            }}
            style={[st.primaryBtn, { flex: 1 }]}
          >
            <Text style={st.btnText}>確定帶牠回家 ♥</Text>
          </Pressable>
        </View>
      </View>
    </Backdrop>
  );
}

const st = StyleSheet.create({
  root: { width: '100%', aspectRatio: LITTER_ROOM_BASE_ASPECT.width / LITTER_ROOM_BASE_ASPECT.height, borderRadius: 14, overflow: 'hidden', backgroundColor: COLORS.paper },
  bg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  topRow: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 320 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: DRAWER_BG, alignItems: 'center', justifyContent: 'center' },
  iconImg: { width: 28, height: 28 },
  titleBox: { backgroundColor: DRAWER_BG, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center' },
  title: { fontFamily: FONT, fontSize: 18, fontWeight: '700', color: COLORS.text },
  sparkle: { width: 14, height: 14, marginRight: 3 },
  capsule: { backgroundColor: DRAWER_BG, borderRadius: 999, paddingHorizontal: 10, minHeight: 32, justifyContent: 'center' },
  small: { fontFamily: FONT, fontSize: 13, color: COLORS.text },
  caption: { fontFamily: FONT, fontSize: 13, color: COLORS.textSecondary, marginVertical: 4 },
  eggBanner: { position: 'absolute', top: 64, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.butter, borderRadius: 16, padding: 8, zIndex: 330 },
  eggText: { fontFamily: FONT, fontSize: 14, fontWeight: '700', color: COLORS.text, flexShrink: 1 },
  crown: { width: 18, height: 18, marginRight: 4 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingBottom: 8, zIndex: 300 },
  avatarRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 6 },
  avatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: DRAWER_BG, alignItems: 'center', justifyContent: 'center', marginHorizontal: 3 },
  avatarOn: { borderColor: COLORS.pinkStrong, borderWidth: 4, backgroundColor: COLORS.pink },
  avatarEmpty: { width: 54, height: 54, marginHorizontal: 3 },
  avatarCrown: { position: 'absolute', top: -4, right: -4, width: 20, height: 20 },
  drawerWrap: { backgroundColor: DRAWER_BG, borderRadius: 24, padding: 12, paddingTop: 30 },
  panelCollapsed: { backgroundColor: DRAWER_BG, borderRadius: 24, paddingHorizontal: 12, paddingBottom: 8, paddingTop: 30 },
  toggleBtn: { position: 'absolute', top: 4, right: 8, minWidth: 40, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.pink, alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  toggleText: { fontFamily: FONT, fontSize: 14, color: COLORS.text },
  avatarCheck: { position: 'absolute', bottom: -4, right: -4, width: 22, height: 22 },
  focusCard: { backgroundColor: DRAWER_BG, borderRadius: 24, padding: 14, alignItems: 'center', borderWidth: 3, borderColor: COLORS.pink },
  takeHome: { position: 'absolute', right: 12, minHeight: 44, borderRadius: 22, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: CONFIRM_BG, zIndex: 340 },
  infoHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  gender: { width: 20, height: 20, marginRight: 4 },
  infoName: { fontFamily: FONT, fontSize: 17, fontWeight: '700', color: COLORS.text },
  pill: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 4 },
  tagScroll: { flex: 1, marginTop: 4 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 4 },
  tag: { backgroundColor: COLORS.butter, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 4, marginBottom: 2 },
  tagText: { fontFamily: FONT, fontSize: 12, color: COLORS.text },
  lockedHint: { fontFamily: FONT, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  actions: { flexDirection: 'row', marginTop: 6 },
  secondaryBtn: { flex: 1, flexDirection: 'row', minHeight: 42, borderRadius: 21, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.sheet, borderWidth: 1, borderColor: COLORS.pink, marginRight: 6 },
  primaryBtn: { flex: 1, flexDirection: 'row', minHeight: 42, borderRadius: 21, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: CONFIRM_BG },
  primaryBtnFull: { minHeight: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: CONFIRM_BG },
  secondaryBtnFull: { minHeight: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.sheet, borderWidth: 1, borderColor: COLORS.pink },
  btnText: { fontFamily: FONT, fontSize: 15, fontWeight: '700', color: COLORS.text },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(58,40,30,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 500 },
  modal: { width: '100%', backgroundColor: DRAWER_BG, borderRadius: 24, padding: 16, borderWidth: 3, borderColor: COLORS.pink },
  modalTitle: { fontFamily: FONT, fontSize: 20, fontWeight: '700', color: COLORS.text, marginBottom: 8, textAlign: 'center' },
  modalText: { fontFamily: FONT, fontSize: 16, color: COLORS.text, marginBottom: 12 },
  input: { flex: 1, minHeight: 42, borderRadius: 14, borderWidth: 1, borderColor: COLORS.pink, backgroundColor: '#FFFFFF', paddingHorizontal: 10, fontFamily: FONT, color: COLORS.text },
  errorText: { fontFamily: FONT, fontSize: 13, color: COLORS.text, backgroundColor: COLORS.pink, borderRadius: 10, padding: 6, marginTop: 6 },
  birth: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 600 },
  birthGlow: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,217,138,0.7)' },
});
