/**
 * SCR-ADOPT-01「拾起你我緣分」配對中控台（Android，#232 PR-2）。
 * 只負責呈現：流程動作由 App 派發；基因、機率、補格一律取自 adoption-flow／view-model/hub.ts（UI 不解讀基因型）。
 * 圖示、底圖以 Metro 靜態 require（assets/ 已在 watchFolders）；字型 jf-openhuninn 由 android/app/src/main/assets/fonts 提供。
 * 不出現「怎麼挑爸媽？」入口與 ico_12。
 */
import React, { useEffect, useState } from 'react';
import { Image, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ParentPairView, ParentView, PairingPreviewView, R1LitterStatus } from '@shinuan/adoption-flow';
import { cancelComposeGroup, getAppearanceCardUri, isComposeCancelled, newComposeGroupId } from '../compose/compose-service';
import { birthDisabled, canConfirmParent, freeQuotaBadgeText } from '../hub/hub-logic';
import { CatRoomScreen } from './cat-room-ui';
import { Breathing } from './motion';
import { buildPreviewSlots, buildProbabilityBar } from '../view-model/hub';
import { breedLabel, parentName } from '../view-model/parents';
import { parentRoleLabel } from '../view-model/labels';
import { COLORS } from './ui';

export const HUB_FONT = 'jf-openhuninn';

const BG = require('../../../../assets/scene/backgrounds/room_bg__breeding_hub.png');
const ICO_MALE = require('../../../../assets/scene/adoption-icons/ico_04a_gender_male.png');
const ICO_FEMALE = require('../../../../assets/scene/adoption-icons/ico_04b_gender_female.png');
const ICO_CHECK = require('../../../../assets/scene/adoption-icons/ico_05_selected_check.png');
const ICO_PAW = require('../../../../assets/scene/adoption-icons/ico_06_cat_paw.png');
const ICO_HEART = require('../../../../assets/scene/adoption-icons/ico_07_double_heart.png');
const ICO_SPARKLE = require('../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png');
const ICO_MYSTERY = require('../../../../assets/scene/adoption-icons/ico_09_mystery_question.png');

const ROLE_FATHER_BG = '#A9CBE3';
const ROLE_MOTHER_BG = '#F7C8C4';
const ROLE_TEXT = '#3A281E';

const BAR_BG = { likeFather: COLORS.card, likeMother: COLORS.butter, surprise: COLORS.pink } as const;

function Swatch({ hex, size, testID }: { hex: string | null; size: number; testID?: string }): React.JSX.Element {
  return (
    <View
      testID={testID}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: hex ?? COLORS.disabledBg, opacity: 0.85, borderWidth: 2, borderColor: COLORS.card }}
    />
  );
}

type PetAppearance = ParentView['displayAppearance'];
type ImgState = 'pending' | 'ready' | 'failed';

/** 外觀 → 穩定短鍵（djb2；僅作合成快取鍵／檔名，不解讀基因型）。 */
export function appearanceKey(appearance: PetAppearance): string {
  const str = JSON.stringify(appearance);
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * 以 PetAppearance 合成 7 層 2D 靜態圖（compose-service.getAppearanceCardUri）。
 * 合成中以 `fallback` 佔位；失敗（或合成環境未注入）降級為 `fallback`，不崩潰。
 * `frosted`：柔霧毛玻璃遮罩（blurRadius ＋ 淡奶油覆蓋），用於未解鎖感的代表花色預覽。
 */
function AppearanceImage(props: {
  appearance: PetAppearance;
  size: number;
  fallback: React.JSX.Element;
  testID: string;
  frosted?: boolean;
}): React.JSX.Element {
  const { appearance, size } = props;
  const [uri, setUri] = useState<string | null>(null);
  const [state, setState] = useState<ImgState>('pending');
  const key = appearanceKey(appearance);
  useEffect(() => {
    let alive = true;
    setState('pending');
    setUri(null);
    const group = newComposeGroupId('hub');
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
        if (!alive) return;
        setUri(u);
        setState('ready');
      },
      (e: unknown) => {
        settled = true;
        if (alive && !isComposeCancelled(e)) setState('failed');
      },
    );
    return () => {
      alive = false;
      if (!settled) cancelComposeGroup(group);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (state !== 'ready' || uri === null) {
    return (
      <View testID={props.testID} accessibilityState={{ busy: state === 'pending' }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {state === 'pending' && props.frosted ? <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: COLORS.sheet }} /> : props.fallback}
      </View>
    );
  }
  return (
    <View testID={props.testID} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <Image
        source={{ uri }}
        style={{ width: size, height: size }}
        resizeMode="contain"
        blurRadius={props.frosted ? 6 : 0}
        onError={() => setState('failed')}
      />
      {props.frosted ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: COLORS.sheet, opacity: 0.45 }} /> : null}
    </View>
  );
}

function ParentCard(props: { role: 'father' | 'mother'; parentId: string; view: ParentView | null; onPress: () => void }): React.JSX.Element {
  const { view, parentId } = props;
  const male = props.role === 'father';
  const name = view?.parent.name ?? parentName(parentId);
  return (
    <Pressable testID={`hub-parent-${props.role}`} onPress={props.onPress} style={s.parentCard} accessibilityRole="button">
      <View testID={`hub-role-capsule-${props.role}`} style={[s.roleCapsule, { backgroundColor: male ? ROLE_FATHER_BG : ROLE_MOTHER_BG }]}>
        <Image source={male ? ICO_MALE : ICO_FEMALE} style={s.roleIcon} />
        <Text style={s.roleText}>{male ? '爸爸' : '媽媽'}</Text>
      </View>
      <Image source={ICO_CHECK} style={s.check} />
      <Pressable
        testID={`hub-change-${props.role}`}
        accessibilityRole="button"
        accessibilityLabel={male ? '更換爸爸' : '更換媽媽'}
        onPress={props.onPress}
        hitSlop={8}
        style={s.swapBtn}
      >
        <Text style={s.swapText}>↻</Text>
      </Pressable>
      {view ? (
        <Breathing index={male ? 0 : 1}>
          <AppearanceImage
            appearance={view.displayAppearance}
            size={96}
            testID={`hub-parent-image-${props.role}`}
            fallback={<Swatch hex={view.displayAppearance.colorParams.primaryHex} size={72} testID={`hub-parent-swatch-${props.role}`} />}
          />
        </Breathing>
      ) : null}
      <Text style={s.parentName} numberOfLines={1}>
        {name}
      </Text>
      <View style={s.row}>
        <Image source={male ? ICO_MALE : ICO_FEMALE} style={s.gender} />
        <Text style={s.small}>
          {view ? breedLabel(view.parent.breedId) : parentRoleLabel(male ? 'male' : 'female')}
        </Text>
      </View>
    </Pressable>
  );
}

export function AdoptHubScreen(props: {
  preview: PairingPreviewView;
  pairs: readonly ParentPairView[];
  /** 無 listParents（mock／夾具）時為 null：父母卡降級為文字卡。 */
  parentViews: readonly ParentView[] | null;
  status: R1LitterStatus | null;
  canResume: boolean;
  birthLabel?: string;
  onBirth: () => void;
  /** 換貓：呼叫端送 [BACK, SELECT_PARENTS(新配對)]。 */
  onSwap: (fatherId: string, motherId: string) => void;
  extra?: React.ReactNode;
}): React.JSX.Element {
  const { preview, parentViews } = props;
  const [picking, setPicking] = useState<'father' | 'mother' | null>(null);
  const fatherId = preview.fatherParentId;
  const motherId = preview.motherParentId;
  const find = (id: string): ParentView | null => parentViews?.find((v) => v.parent.parentId === id) ?? null;
  const bar = buildProbabilityBar(preview);
  const slots = buildPreviewSlots(preview.topCoats);
  const badge = freeQuotaBadgeText(props.status);
  const disabled = birthDisabled(props.status, props.canResume);

  if (picking !== null && parentViews !== null) {
    // SCR-ADOPT-02A／02B：貓屋取代原平面挑選清單；確認後以 onSwap（swapParentsActions）回中控台。
    return (
      <CatRoomScreen
        role={picking}
        views={parentViews}
        currentParentId={picking === 'father' ? fatherId : motherId}
        onBack={() => setPicking(null)}
        isOffered={(id) => canConfirmParent(props.pairs, picking, id, fatherId, motherId)}
        onConfirm={(id) => {
          setPicking(null);
          const f = picking === 'father' ? id : fatherId;
          const m = picking === 'mother' ? id : motherId;
          if (f !== fatherId || m !== motherId) props.onSwap(f, m);
        }}
      />
    );
  }

  return (
    <ImageBackground source={BG} style={s.root} resizeMode="cover" testID="hub-root">
      <View style={s.topRow}>
        <Text style={s.title}>拾起你我緣分</Text>
        {badge ? (
          <View style={s.badge} testID="hub-quota-badge">
            <Image source={ICO_PAW} style={s.badgeIcon} />
            <Text style={s.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {props.extra}
      <View style={s.pairRow}>
        <ParentCard role="father" parentId={fatherId} view={find(fatherId)} onPress={() => parentViews !== null && setPicking('father')} />
        <Image source={ICO_HEART} style={s.heart} />
        <ParentCard role="mother" parentId={motherId} view={find(motherId)} onPress={() => parentViews !== null && setPicking('mother')} />
      </View>
      <View style={s.panel}>
        <Text style={s.heading} testID="hub-prob-title">這對爸媽的寶寶預測</Text>
        <View style={s.bar} testID="probability-bar">
          {bar
            .filter((g) => g.pct > 0)
            .map((g) => (
              <View key={g.key} style={{ flex: g.widthPct, backgroundColor: BAR_BG[g.colorRole], justifyContent: 'center', alignItems: 'center' }}>
                <Text style={s.small}>{g.pct}%</Text>
              </View>
            ))}
        </View>
        <View style={s.row}>
          {bar.map((g) => (
            <Text key={g.key} style={[s.small, { marginRight: 10 }]}>
              {g.label} {g.pct}%
            </Text>
          ))}
        </View>
        <View style={s.slotRow} testID="hub-preview-slots">
          {slots.map((slot) =>
            slot.kind === 'coat' ? (
              <View key={slot.index} style={s.slot} testID={`hub-slot-${slot.index}`}>
                <AppearanceImage
                  appearance={slot.coat.appearance}
                  size={52}
                  frosted
                  testID={`hub-slot-image-${slot.index}`}
                  fallback={<Swatch hex={slot.coat.colorParams.primaryHex} size={44} />}
                />
              </View>
            ) : (
              <View key={slot.index} style={[s.slot, s.slotMystery]} testID={`hub-slot-${slot.index}`}>
                <Image source={ICO_MYSTERY} style={s.mystery} />
              </View>
            ),
          )}
        </View>
      </View>
      <Pressable
        testID="btn-birth"
        accessibilityRole="button"
        disabled={disabled}
        onPress={props.onBirth}
        style={({ pressed }) => [s.birth, { backgroundColor: pressed ? COLORS.coralPressed : COLORS.coral }, disabled ? { backgroundColor: COLORS.disabledBg } : null]}
      >
        <Image source={ICO_SPARKLE} style={s.gender} />
        <Text style={[s.birthText, disabled ? { color: COLORS.disabledText } : null]}>{props.birthLabel ?? '迎接一胎小貓'}</Text>
      </Pressable>
    </ImageBackground>
  );
}

const s = StyleSheet.create({
  root: { padding: 12, borderRadius: 14, overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontFamily: HUB_FONT, fontSize: 22, fontWeight: '700', color: COLORS.text },
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 999, paddingHorizontal: 8, height: 26 },
  badgeIcon: { width: 14, height: 14, marginRight: 3 },
  badgeText: { fontFamily: HUB_FONT, fontSize: 12, color: COLORS.text },
  roleCapsule: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', borderRadius: 999, paddingHorizontal: 10, height: 26, marginBottom: 4 },
  roleIcon: { width: 16, height: 16, marginRight: 3 },
  roleText: { fontFamily: HUB_FONT, fontSize: 14, fontWeight: '700', color: ROLE_TEXT },
  swapBtn: { position: 'absolute', bottom: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.pink, alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  swapText: { fontFamily: HUB_FONT, fontSize: 15, color: ROLE_TEXT },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  pairRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  parentCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 24, padding: 10, alignItems: 'center' },
  check: { position: 'absolute', top: 6, right: 6, width: 24, height: 24 },
  parentName: { fontFamily: HUB_FONT, fontSize: 16, fontWeight: '700', color: COLORS.text, marginTop: 6 },
  gender: { width: 20, height: 20, marginRight: 4 },
  heart: { width: 32, height: 32, marginHorizontal: 4 },
  small: { fontFamily: HUB_FONT, fontSize: 13, color: COLORS.text },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 },
  tag: { backgroundColor: COLORS.butter, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, margin: 2 },
  tagText: { fontFamily: HUB_FONT, fontSize: 12, color: COLORS.text },
  panel: { backgroundColor: COLORS.card, borderRadius: 24, padding: 12, marginTop: 10 },
  heading: { fontFamily: HUB_FONT, fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  bar: { flexDirection: 'row', height: 28, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.textSecondary, marginBottom: 6 },
  slotRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  slot: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden', borderWidth: 2, borderColor: COLORS.card, backgroundColor: COLORS.sheet, alignItems: 'center', justifyContent: 'center' },
  slotMystery: { borderWidth: 2, borderStyle: 'dashed', borderColor: COLORS.textSecondary, backgroundColor: 'transparent' },
  mystery: { width: 28, height: 28 },
  birth: { flexDirection: 'row', minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  birthText: { fontFamily: HUB_FONT, fontSize: 20, fontWeight: '700', color: COLORS.text },
  pickPanel: { backgroundColor: COLORS.sheet, borderRadius: 28, padding: 12, marginTop: 10 },
  pickScroll: { maxHeight: 280 },
  pickRow: { flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', backgroundColor: COLORS.card, marginBottom: 6 },
  pickName: { flex: 1, fontFamily: HUB_FONT, fontSize: 15, color: COLORS.text, marginLeft: 8 },
  cancel: { minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.coral, marginTop: 6 },
  cancelText: { fontFamily: HUB_FONT, fontSize: 16, fontWeight: '700', color: COLORS.text },
});
