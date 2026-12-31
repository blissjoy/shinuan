/**
 * 首頁的貓碗、貓砂盆、食性與連續照顧（手機與網頁共用，#350；PRD v2.1.36 §3.2、§8.C.3、§8.C.4、§8.D）。
 * 只把 Game Core 的狀態換成畫面內容；份數、新鮮度與天數都由 Game Core 計算。
 */
import {
  CARE_STREAK_REWARD_COINS,
  CARE_STREAK_REWARD_DAYS,
  ECONOMY_COIN_REASONS,
  ECONOMY_REJECTION_REASONS,
  MVP_QUIRK_DEFINITIONS,
  PERSONALITY_TRAIT_IDS,
  careStreakStatus,
  initialKnownTrait,
} from '@shinuan/game-core';
import type { CareStreakStatus, GameEngine } from '@shinuan/game-core';
import type { AdoptedGameConfig } from './adopted-save';
import { EAT_ITEM_ID, WATER_ITEM_ID, type GameSessionEngineResult } from './game-session';
import type { LitterBoxLevel } from './home-room';
import { BOWL_MENU_ICONS, type HomeIconId } from './home-toolbar';

type ViewModel = ReturnType<GameEngine['getViewModel']>;
export type HomeBowls = NonNullable<ViewModel['bowls']>;
export type BowlKind = keyof HomeBowls;
export type BowlFreshness = NonNullable<HomeBowls['food']['freshness']>;
type FeedingTraits = NonNullable<ViewModel['revealedFeedingTraits']>;
type TraitId = NonNullable<ViewModel['revealedTraits']>[number];
type QuirkId = keyof typeof MVP_QUIRK_DEFINITIONS;

/** 貓砂盆的內容（PRD §8.C.5、§8.D，#416）。 */
export interface LitterBoxView {
  readonly level: LitterBoxLevel;
  /** 太久沒清。 */
  readonly overdue: boolean;
}

export interface HomeCareView {
  readonly bowls: HomeBowls;
  readonly traits: FeedingTraits;
  /** 已知的特徵（剛領養就知道的個性與之後發掘者）。 */
  readonly revealed: readonly TraitId[];
  /** 已發現的小怪癖。 */
  readonly quirks: readonly QuirkId[];
  readonly streak: CareStreakStatus;
  /** 碗裡是還能吃的背包食物：倒掉或換掉前要先確認（§8.C.4 第 1 點）。 */
  readonly valuable: Readonly<Record<BowlKind, boolean>>;
  /** 家門是否上鎖（#370）。 */
  readonly doorLocked: boolean;
  readonly litterBox: LitterBoxView;
}

const FREE_ITEM: Readonly<Record<BowlKind, string>> = { food: EAT_ITEM_ID, water: WATER_ITEM_ID };

export function homeCareView(engine: GameEngine, config: AdoptedGameConfig, now: number, timezoneOffsetMinutes: number): HomeCareView | null {
  // Game Core 未提供 litterBox 時視為乾淨。
  const { bowls, revealedFeedingTraits, revealedTraits, homeDoorLocked, litterBox } = engine.getViewModel();
  if (bowls === undefined || revealedFeedingTraits === undefined) return null;
  const { pet, dailyLimits } = engine.getState();
  const valuable = (kind: BowlKind): boolean => {
    const { itemId, freshness } = bowls[kind];
    if (itemId === null || freshness === null || freshness === 'spoiled') return false;
    return config.foodCatalog.items.find((i) => i.itemId === itemId)?.vendorInfo.productType !== 'free';
  };
  return {
    bowls,
    traits: revealedFeedingTraits,
    revealed: revealedTraits ?? [],
    quirks: pet.discoveredQuirks ?? [],
    streak: careStreakStatus(dailyLimits.careStreak, now, timezoneOffsetMinutes, pet.isCarePaused),
    valuable: { food: valuable('food'), water: valuable('water') },
    doorLocked: homeDoorLocked ?? true,
    litterBox: { level: litterBox?.level ?? 'clean', overdue: litterBox?.overdue ?? false },
  };
}

export type BowlAction = 'fill' | 'empty';

/** 此操作會不會倒掉還能吃的背包食物。 */
export function bowlActionNeedsConfirm(care: HomeCareView | null, kind: BowlKind, action: BowlAction): boolean {
  if (care === null || !care.valuable[kind]) return false;
  return action === 'empty' || care.bowls[kind].itemId !== FREE_ITEM[kind];
}

/** 放碗、倒碗、清理貓砂盆的結果與獎勵（依 Game Core 事件）。 */
export interface CareOutcome {
  readonly bowl: 'filled' | 'full' | 'emptied' | null;
  /** 本次發放的連續照顧獎勵積分；沒有為 0。 */
  readonly reward: number;
  /** 清理貓砂盆的結果；不是清理時沒有這一欄。 */
  readonly litterBox?: 'cleaned' | 'already_clean';
}

const LITTER_BOX_ALREADY_CLEAN = 'LITTER_BOX_ALREADY_CLEAN';

export function careOutcome(result: GameSessionEngineResult): CareOutcome {
  let bowl: CareOutcome['bowl'] = null;
  let reward = 0;
  let litterBox: CareOutcome['litterBox'];
  for (const e of result.events) {
    if (e.type === 'BowlFilled') bowl = 'filled';
    else if (e.type === 'BowlEmptied') bowl = 'emptied';
    else if (e.type === 'CommandRejected' && e.reason === ECONOMY_REJECTION_REASONS.BOWL_ALREADY_FULL) bowl = 'full';
    else if (e.type === 'LitterBoxCleaned') litterBox = 'cleaned';
    else if (e.type === 'CommandRejected' && e.reason === LITTER_BOX_ALREADY_CLEAN) litterBox = 'already_clean';
    else if (e.type === 'CoinsChanged' && e.reason === ECONOMY_COIN_REASONS.CARE_STREAK_REWARD) reward += e.delta;
  }
  return { bowl, reward, ...(litterBox !== undefined && { litterBox }) };
}

const BOWL_NAME: Readonly<Record<BowlKind, string>> = { food: '飼料', water: '水' };
const FRESHNESS_TEXT: Readonly<Record<BowlFreshness, string>> = { fresh: '還很新鮮', stale: '不太新鮮了', spoiled: '該換新的了' };
const FRESHNESS_DOT: Readonly<Record<BowlFreshness, string>> = { fresh: '#6EA55A', stale: '#E1A53C', spoiled: '#968C82' };
const TRAIT_TEXT: Readonly<Record<BowlKind, Readonly<Record<'low' | 'normal' | 'high', string>>>> = {
  food: { low: '食慾：不愛吃', normal: '食慾：普通', high: '食慾：很愛吃' },
  water: { low: '喝水：不愛喝', normal: '喝水：普通', high: '喝水：很愛喝' },
};
const UNKNOWN_TRAIT = '？？？';
const UNKNOWN_FEEDING: Readonly<Record<BowlKind, string>> = { food: `食慾：${UNKNOWN_TRAIT}`, water: `喝水：${UNKNOWN_TRAIT}` };
const PERSONALITY_WORDS: Readonly<Record<(typeof PERSONALITY_TRAIT_IDS)[number], string>> = {
  affection: '親人',
  curiosity: '好奇',
  laziness: '慵懶',
  tsundere: '傲嬌',
};
const TRAIT_KEY = { food: 'appetite', water: 'thirst' } as const;

export type BowlButtonId = 'fill' | 'empty' | 'confirm' | 'close';

/** 要倒掉仍新鮮的背包食物時的確認內容。 */
export interface BowlPanel {
  readonly title: string;
  /** 新鮮度圓點顏色。 */
  readonly dot: string | null;
  readonly detail: string;
  readonly buttons: readonly { readonly id: BowlButtonId; readonly label: string }[];
}

/** 知道的個性寫在前面，其餘各一個「？？？」；不透露未知的是哪一項。 */
function personalityText(revealed: readonly TraitId[]): string {
  const known = PERSONALITY_TRAIT_IDS.filter((trait) => revealed.includes(trait));
  return PERSONALITY_TRAIT_IDS.map((_, i) => {
    const trait = known[i];
    return trait === undefined ? UNKNOWN_TRAIT : PERSONALITY_WORDS[trait];
  }).join('・');
}

/** 命名畫面的個性（PRD §3.3）：只顯示最高的一項。 */
export function namingPersonalityText(personality: Parameters<typeof initialKnownTrait>[0]): string {
  return personalityText([initialKnownTrait(personality)]);
}

/** 展開的狀態面板裡的特徵（PRD §3.3、§8.D）；小怪癖發現了才列出。 */
export function formatTraitLine({ traits, revealed, quirks }: Pick<HomeCareView, 'traits' | 'revealed' | 'quirks'>): string {
  const feeding = (['food', 'water'] as const).map((kind) => {
    const level = traits[TRAIT_KEY[kind]];
    return level === null ? UNKNOWN_FEEDING[kind] : TRAIT_TEXT[kind][level];
  });
  const lines = [
    `個性：${personalityText(revealed)}`,
    // 不易胖的貓永遠不會揭露體質，所以未揭露時整項不顯示。
    [...feeding, ...(revealed.includes('easy_gain') ? ['體質：容易胖'] : [])].join('　'),
  ];
  if (quirks.length > 0) lines.push(`小怪癖：${quirks.map((id) => MVP_QUIRK_DEFINITIONS[id].name).join('・')}`);
  return lines.join('\n');
}
const BOWL_LABEL: Readonly<Record<BowlKind, string>> = { food: '飼料碗', water: '水碗' };

/** 碗是空的。 */
export function isBowlEmpty(care: HomeCareView, kind: BowlKind): boolean {
  return care.bowls[kind].fill === 'empty';
}

/** 房間裡的碗給螢幕報讀的名稱；驚嘆號只有看得到的人知道，空碗在這裡講明。 */
export function bowlA11yLabel(care: HomeCareView, kind: BowlKind): string {
  return isBowlEmpty(care, kind) ? `${BOWL_LABEL[kind]}，空的` : BOWL_LABEL[kind];
}

const bowlTitle = (care: HomeCareView, kind: BowlKind): string => {
  const { freshness } = care.bowls[kind];
  if (freshness === null) return BOWL_LABEL[kind];
  return `${care.valuable[kind] ? '背包食物' : BOWL_NAME[kind]}・${FRESHNESS_TEXT[freshness]}`;
};

export interface BowlMenu {
  /** 只給螢幕報讀的名稱，含新鮮度；畫面上不寫字。 */
  readonly label: string;
  readonly items: readonly { readonly id: 'fill' | 'empty'; readonly icon: HomeIconId; readonly label: string }[];
}

/** 點房間裡的碗跳出的圖示選單（#395）；空碗沒有「倒掉換新」。等待確認時改用 `bowlPanel`。 */
export function bowlMenu(care: HomeCareView, kind: BowlKind): BowlMenu {
  const icons = BOWL_MENU_ICONS[kind];
  const fill = { id: 'fill', icon: icons.fill, label: '補滿' } as const;
  return {
    label: bowlTitle(care, kind),
    items: isBowlEmpty(care, kind) ? [fill] : [fill, { id: 'empty', icon: icons.empty, label: '倒掉換新' }],
  };
}

/** 等待玩家確認的操作。 */
export function bowlPanel(care: HomeCareView, kind: BowlKind, confirm: BowlAction): BowlPanel {
  const { freshness } = care.bowls[kind];
  return {
    title: bowlTitle(care, kind),
    dot: freshness === null ? null : FRESHNESS_DOT[freshness],
    detail: '碗裡是背包的食物，還可以吃，倒掉不會退回。',
    buttons: [{ id: 'confirm', label: confirm === 'empty' ? '確定倒掉' : '換成免費的' }, { id: 'close', label: '先不要' }],
  };
}

export function bowlFeedback(kind: BowlKind, outcome: CareOutcome): string | null {
  switch (outcome.bowl) {
    case 'filled':
      return kind === 'food' ? '飼料裝滿了 🐟' : '水裝滿了 💧';
    case 'full':
      return kind === 'food' ? '飼料還是滿的，也很新鮮' : '水還是滿的，也很新鮮';
    default:
      return null;
  }
}

const LITTER_BOX_TEXT: Readonly<Record<LitterBoxLevel, string>> = { clean: '貓砂盆很乾淨', pee: '有尿尿', poop: '有便便', both: '有尿尿和便便' };

export type LitterBoxButtonId = 'clean' | 'close';

/** 點貓砂盆只跳出這顆貓砂鏟按鈕，乾淨時也一樣；不寫字，這是給螢幕報讀的名稱。 */
export const LITTER_BOX_CLEAN_LABEL = '清理';

/** 房間裡的貓砂盆給螢幕報讀的名稱；髒了講明內容。 */
export function litterBoxA11yLabel({ litterBox: { level, overdue } }: HomeCareView): string {
  return level === 'clean' ? '貓砂盆' : `貓砂盆，${LITTER_BOX_TEXT[level]}${overdue ? '，該清了' : ''}`;
}

export function litterBoxFeedback(outcome: CareOutcome): string | null {
  if (outcome.litterBox === undefined) return null;
  return outcome.litterBox === 'cleaned' ? '貓砂盆清乾淨了' : LITTER_BOX_TEXT.clean;
}

export const rewardFeedback = (coins: number): string => `連續照顧 ${CARE_STREAK_REWARD_DAYS} 天，得到 ${coins} 積分 🎉`;

/** 連續照顧進度，兩行。 */
export function formatStreakLine({ days, fed, watered, interacted }: CareStreakStatus): string {
  const mark = (done: boolean): string => (done ? '✓' : '－');
  return `連續照顧 ${days}／${CARE_STREAK_REWARD_DAYS} 天（滿 ${CARE_STREAK_REWARD_DAYS} 天 +${CARE_STREAK_REWARD_COINS} 積分）\n今天：餵食${mark(fed)} 喝水${mark(watered)} 陪伴${mark(interacted)}`;
}
