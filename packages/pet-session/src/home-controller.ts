/**
 * Home Tier 1 互動純邏輯（純 TS，不 import react-native；計時器以依賴注入，Node 可測）。
 *
 * 純前端暫態：互動時長與連戳哈氣數值引用 Game Core 常數（單一來源），不寫存檔。coreAnimIndex 對照：0 idle、3 睡覺、5 摸頭、7 玩耍。
 *
 * 重複觸發策略（決定）：摸頭播放中再次摸頭一律「忽略」，不重啟計時，也不給 feedback；播完回 idle 後才可再次觸發。
 *   餵食、喝水只動 feedback，重複觸發會「重啟」feedback 計時。
 * 雙擊頭部（#333）：播放中或結算中再點頭以 `busy` 交給 `interact` 判斷，只有 800 ms 內的第 2 下才結算；「摸頭」按鈕沒有部位，不算雙擊。
 *   翻肚、被摸醒與醒來後才輪到的互動由 Game Core 決策播放（`shown`），以 `setBasePose` 交入並立即取代播放中的摸頭。
 * 睡眠中 pet／eat／water 被忽略並給 feedback「睡覺中，先叫醒牠」（同樣 FEEDBACK_MS 後清除）。
 * sleep 於 pet 播放中觸發：取消該動作計時並直接進入睡眠。
 * 連戳哈氣（D-263-37）：不再由 App 重寫窗口邏輯。點身體下半部（摸背 back 或尾巴 tail）走 `interact('poke')`（Game Core `PokePet`），
 *   其餘走 `interact('pet')`（`PetCat`）；是否哈氣完全依 engine 回傳的行為決策（`hiss`）。哈氣表現（4 秒、中斷進行中動畫）為純前端動畫。
 * 餵食走 `interact('eat')`、喝水走 `interact('water')`：把免費飼料／水補滿碗（`FillBowl`，#350）；貓吃不吃由 Game Core 決定，
 *   吃喝動作與其他沒互動姿勢一樣由 `setBasePose` 交入。點碗開啟選單，可換新補滿，或倒掉（`EmptyBowl`）後立即補滿；會倒掉還能吃的背包食物時先確認。
 * 沒有互動時的姿勢（#338）：`setBasePose` 交入 Game Core 決策換算的姿勢；互動、哈氣或手動睡眠進行中先記住，結束後套用最新姿勢。
 *   舞台未提供 `applyPose` 或尚未收到姿勢時，回到站立待機。
 * 走動（#333）：姿勢要求移動且沒有互動時，才由 `home-motion` 推進位置；互動一開始就停在原地。
 * 跳躍（#333）：蓄力、空中、落地姿勢暫時蓋過沒互動時的姿勢；途中摸頭與玩耍忽略（不結算），按睡覺則落地後才睡；
 *   互動結算中或播放中不起跳。站穩後以 `onLanded` 通知。
 * 拖曳（#333）：抓起到放手站穩沿用跳躍途中的規則，不結算互動；站穩後同樣以 `onLanded` 通知，被打斷的跳躍決策就此結束。
 *   interact 回 `ok:false`（儲存失敗／時鐘回撥／存檔版本較新）時該次互動不播動畫，只顯示提示。未提供 interact 時只做動畫（測試用）。
 * 走到貓砂盆（#416）：走去、坐一會兒、走回原位，途中的姿勢暫時蓋過沒互動時的姿勢；貓閒著才開始，有互動或其他動作就中止，不補演。
 * 玩具（#416、#421）：以 `throwToy` 丟出，貓要不要玩由 Game Core 決定；毛線球一丟就滾，逗貓棒在貓不玩時自己動，這期間可以再丟。
 *   要玩時，選毛線球會先走到球旁（貓在坐墊、窗台、跳台上時先跳下來；不是閒著或減少動態時，在原地玩），到了才結算並播玩耍；睡著的貓等醒來才過來。
 *   途中有其他互動、拖曳、睡覺或離開首頁就不玩，也不補玩。
 * 貓在外面時丟玩具（#421，`outing`）：答應就先結束桌面顯示，等首頁、舞台與回家後的新姿勢都到齊，再從門口走進來玩；不答應只顯示文字。
 * 走去某處（§8.B.5）：姿勢帶 `go` 時走過去或跳上去，以 `onDestination` 回報到了沒（同一趟只回報一次）。互動、拖曳、睡覺或離開首頁就放棄，
 *   不補走也不回報；走貓砂盆途中先記住，結束後才處理。減少動態時不走、不跳。
 * 側走（#292）：側走期間舞台只由 `setSideWalk` 寫入，姿勢只先記住；離開側面後才補寫目前姿勢，之後才輪到新動作。
 */

import { LOCAL_MOTION_INDEX_MAP, type SideWalkView, type TouchRegion } from '@shinuan/cat-rive-bridge';
import { BEHAVIOR_CONSTANTS, type FavoriteSpot } from '@shinuan/game-core';
import { mapTouchToStimulus } from '@shinuan/motion-physics/orchestration';
import type { CatCue, PropSfxId } from './audio';
import type { BehaviorDestination } from './behavior-rive';
import type { HomeStay, InteractionKind, SessionActionResult } from './game-session';
import { bowlFeedback, careOutcome, litterBoxFeedback, rewardFeedback, type BowlAction, type BowlButtonId, type BowlKind, type CareOutcome, type LitterBoxButtonId, type LitterBoxView } from './home-care';
import { createHomeMotion, HOME_WALK_RANGE, NO_AFFORDANCES, type HomeAffordances, type HomeMotionDeps, type HomePerch, type JumpPhase } from './home-motion';
import { resolveHomePose, type HomePose } from './home-pose';
import { BOWL_TAP_RECTS, HOME_CAT, HOME_DOOR_RECT } from './home-room';
import { movingToy, playingToy } from './home-view';
import { SCOOP_SWING_MS, DEFAULT_HOME_TOY, type HomeToyId } from './home-toolbar';
import type { ToyThrowOutcome } from './pet-care-host';

export const PET_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_PET_MS;
export const SLEEP_BLOCK_MS = 2000;
/** 玩耍動作與毛線球滾動的長度。 */
export const PLAY_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_PLAY_MS;
/** 放碗、倒碗結果提示的顯示時間。 */
export const FEEDBACK_MS = 2000;
export const HISS_MS = BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS;
/** 走到貓砂盆旁時貓的位置（房間座標，貓能走到的最右端）與坐著的時間（PRD v2.1.41 §8.D）。 */
export const LITTER_BOX_CAT_X = HOME_WALK_RANGE.right;
export const LITTER_SIT_MS = 4000;
/** 玩毛線球時貓的位置（房間座標）：球滾過來剛好在腳邊。 */
export const BALL_PLAY_CAT_X = HOME_CAT.roomCenterX;
/** 貓從外面回來時出現的位置（房間座標）：門口中央。 */
export const HOME_DOOR_CAT_X = HOME_DOOR_RECT.left + HOME_DOOR_RECT.width / 2;
/** 走到飼料碗旁時貓的位置（房間座標）：碗的中央，走不到那麼邊時停在可走範圍內。 */
export const BOWL_CAT_X = Math.max(HOME_WALK_RANGE.left, BOWL_TAP_RECTS.food_bowl.left + BOWL_TAP_RECTS.food_bowl.width / 2);
/** 停下時離目標多遠以內算走到（房間座標）。 */
const ARRIVE_NEAR = 20;
const SPOT_PERCH: Partial<Record<FavoriteSpot, HomePerch['id']>> = { windowsill: 'sill', shelf: 'shelf' };
/** 貓答應玩之後，最多等這麼久讓牠醒來或從外面回來；短於 Game Core 站著等的 30 秒，留時間走過去。 */
export const TOY_CALL_MS = 15_000;
/** 互動失敗提示（儲存失敗、時鐘回撥）的顯示時間。 */
export const NOTICE_MS = 3000;
/** 家門切換成功後的說明與顯示時間。 */
const DOOR_NOTICE = { ms: 3000, locked: '門上鎖了，牠不會自己出門', unlocked: '門沒上鎖，牠可以自己出門' } as const;

export const ANIM_IDLE = 0;
export const ANIM_SLEEP = 3;
export const ANIM_PET = 5;
export const ANIM_PLAY = 7;

export const SLEEPING_BLOCK_FEEDBACK = '睡覺中，先叫醒牠';
/** 貓在外面，丟了玩具牠不想回來。 */
export const TOY_AWAY_FEEDBACK = '牠在外面玩，沒理你';

export interface HomeState {
  readonly coreAnimIndex: number;
  readonly isSleeping: boolean;
  readonly feedback: string | null;
  readonly hissing?: boolean | undefined;
  readonly region?: TouchRegion | undefined;
  /** 沒有互動時正在顯示的姿勢；互動、哈氣或手動睡眠中為 undefined。 */
  readonly pose?: HomePose | undefined;
  /** 開啟中的貓碗面板；`confirm` 為等待玩家確認的操作。 */
  readonly bowlPanel?: { readonly bowl: BowlKind; readonly confirm: BowlAction | null } | undefined;
  /** 貓砂盆選單開著；不與貓碗面板同時開。 */
  readonly litterBoxOpen?: boolean | undefined;
  /** 正在鏟貓砂：清理已結算，畫面上的貓砂盆在鏟完前維持這個樣子。 */
  readonly scooping?: LitterBoxView | undefined;
  /** 最近一次玩耍用的玩具；是否正在玩看 `playingToy`。 */
  readonly toy?: HomeToyId | undefined;
  /** 貓答應玩這個玩具，正醒來或走過來，還沒開始玩。 */
  readonly toyCall?: HomeToyId | undefined;
  /** 自己在動的玩具：丟出去的毛線球，或貓不想玩的逗貓棒。 */
  readonly toyMoving?: HomeToyId | undefined;
  /** 玩具開始動的累計次數；改變時畫面從頭播放。 */
  readonly toyRuns?: number | undefined;
}

export type InteractKind = InteractionKind;
/** 點到貓的頭；`busy`＝上一個動作還在播放或結算，只有構成雙擊才算數。 */
export type HeadTap = 'free' | 'busy';
export type InteractOutcome =
  | { readonly ok: true; /** engine 行為決策為哈氣（turn_back_angry＋hiss）。 */ readonly hiss: boolean; readonly care?: CareOutcome; /** 首頁不用播動作：由決策播放，或這一下不算。 */ readonly shown?: boolean; /** 貓對這次操作叫的一聲。 */ readonly cue?: CatCue }
  | { readonly ok: false; readonly message: string };

/** Game Session 結果 → 首頁控制器用的精簡結果（哈氣依 engine 回傳的行為決策）。 */
export function outcomeFromSession(r: SessionActionResult): InteractOutcome {
  if (!r.ok) return { ok: false, message: r.message };
  const b = r.result.viewModel.behavior;
  return { ok: true, hiss: b.animationId === 'turn_back_angry' && b.soundId === 'hiss', care: careOutcome(r.result) };
}

export type HomeActionName = 'pet' | 'eat' | 'sleep' | 'wake' | 'water';

/** 貓在外面時丟玩具所需的操作。 */
export interface HomeOuting {
  /** 貓在家、在外面，或正在出門、回家（`busy`：不能丟玩具）。 */
  phase(): 'home' | 'out' | 'busy';
  /** 以「貓在外面」丟出玩具；答應時 Game Core 已把貓算成在家，結果須帶 `stay`。 */
  throwToy(): Promise<ToyThrowOutcome>;
  /** 結束桌面顯示，讓貓回到首頁；失敗時自行顯示原因並回 false。貓答應後一定會呼叫一次，即使已取消不玩。 */
  bringHome(stay: HomeStay): Promise<boolean>;
}

export interface HomeControllerDeps {
  apply: (index: number, region?: TouchRegion) => Promise<unknown>;
  setSleeping: (value: boolean) => Promise<unknown>;
  /** 哈氣狀態交給舞台（mouth 4／tail 4／暫停生命動畫）；未提供則只更新 HomeState。 */
  setHissing?: (value: boolean) => Promise<unknown>;
  /** 套用沒互動時的姿勢；null＝離開該姿勢（清除局部動作與睡姿，回到站立）。 */
  applyPose?: (pose: HomePose | null) => Promise<unknown>;
  /** 走動時的轉身值（-1～1）；只在移動姿勢已套用後呼叫。 */
  turn?: (turnDir: number) => Promise<unknown>;
  /** 套用側走的動作、朝向與速度；null＝離開側面、回到站立，隨後由 `applyPose` 補寫姿勢。未提供時一律正面走路。 */
  setSideWalk?: (view: SideWalkView | null) => Promise<unknown>;
  /** 走動所需的時間、逐格計時與位置；未提供時貓不移動。 */
  motion?: Omit<HomeMotionDeps, 'onSideWalk' | 'onTurn' | 'onJumpPhase' | 'mayJump' | 'onLanded' | 'onStopped'>;
  /** 跳躍結束，或目前無法跳：Game Core 的跳躍決策可以結束了。[afterDrag]：玩家拖曳放下後站穩。 */
  onLanded?: (afterDrag: boolean) => void;
  /** 姿勢要求的目的地走到了（true），或到不了（false）。App 接 `PetCareHost.reachDestination`。 */
  onDestination?: (reached: boolean) => void;
  /** 玩家點了地板且這一下算數。App 接 `PetCareHost.tapFloor`。 */
  onTapFloor?: () => void;
  /** 這隻貓最愛的位置；App 接 `PetCareHost.favoriteSpot`。 */
  favoriteSpot?: () => FavoriteSpot | null;
  /** 互動結算入口（App 接 Game Session；#325 橋接亦經同一入口）。未提供時只做動畫。[once]：同一種互動已結算、還在等貓醒來或吃喝完才播時，這一下不算。 */
  interact?: (kind: InteractKind, headTap?: HeadTap, once?: boolean) => Promise<InteractOutcome>;
  /** 此操作會倒掉還能吃的背包食物，須先確認；未提供視為不必。 */
  needsBowlConfirm?: (bowl: BowlKind, action: BowlAction) => boolean;
  /** 目前的貓砂盆；未提供或為 null 時清理不播貓砂鏟。 */
  litterBox?: () => LitterBoxView | null;
  /** 丟出玩具並回報貓要不要玩；未提供視為一律要。 */
  throwToy?: () => Promise<ToyThrowOutcome>;
  /** 貓會到外面的平台才提供；未提供時貓一律在家。 */
  outing?: HomeOuting;
  /** 減少動態：不走去球旁，在原地玩；清理時貓砂鏟不擺。 */
  reducedMotion?: () => boolean;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  onChange: (state: HomeState) => void;
  /** 動作真的發生時的道具音效：倒飼料、倒水成功、玩具開始動、打開門鎖。App 接 `AudioController.playSfx`。 */
  onSfx?: (id: PropSfxId) => void;
  /** 玩家操作後貓叫的一聲：摸、戳、餵食依結算結果，另有開始玩、被叫醒、被吵到生氣。App 接 `AudioController.playCat`。 */
  onCat?: (cue: CatCue) => void;
}

export interface HomeController {
  getState(): HomeState;
  pet(region?: TouchRegion): Promise<void>;
  /** 拿出指定的玩具，未指定為毛線球；貓不一定過來玩。玩具只影響畫面，效果相同。跳躍途中則落地後才拿出來。 */
  play(toy?: HomeToyId): Promise<void>;
  eat(): Promise<void>;
  sleep(): Promise<void>;
  wake(): Promise<void>;
  water(): Promise<void>;
  /** 把家門設為上鎖或沒上鎖；不叫醒貓。 */
  setDoor(locked: boolean): Promise<void>;
  /** 點碗：開啟或關閉該碗的面板。 */
  tapBowl(bowl: BowlKind): void;
  /** 面板按鈕：換新補滿、倒掉再補滿（需要確認時先詢問）、確認、關閉。 */
  pressBowl(button: BowlButtonId): Promise<void>;
  /** 點貓砂盆：開啟或關閉選單。 */
  tapLitterBox(): void;
  /** 貓砂盆選單按鈕；清理不叫醒貓，睡覺中也可以。 */
  pressLitterBox(button: LitterBoxButtonId): Promise<void>;
  syncStage(): Promise<void>;
  /** 更新沒互動時的姿勢；內容相同時不重寫舞台，只有圖示不同時只更新圖示。 */
  setBasePose(pose: HomePose): void;
  /** 現在能不能抓起貓：首頁與舞台就緒，且不在睡覺、互動或結算中。 */
  canDrag(): boolean;
  /** 抓起貓；不能拖時回 false。 */
  startDrag(): boolean;
  /** 從抓起時算起的總位移（房間座標）。 */
  dragBy(dx: number, dy: number): void;
  /** 放手；[instant]（減少動態、切到背景）時不播落下，直接站到落點。沒在拖曳或落下時不做事。[byPlayer]：玩家放手，不是切到背景。 */
  endDrag(instant?: boolean, byPlayer?: boolean): void;
  /** 首頁是否顯示中；離開首頁時停止走動，位置保留，拖曳中則直接放下。 */
  setVisible(visible: boolean): void;
  /** 點首頁地板空白處；[roomX] 為房間座標（寬 768）。選單或面板開著、拖曳中、睡覺中、貓不在家或減少動態時不算。 */
  tapFloor(roomX: number): void;
  /** 取消還沒開始的玩具：跳躍途中選好、落地後才要玩的（#408），以及等貓從外面回來才要玩的（貓仍會回家）。App 切到背景、送貓出門、重置時呼叫；其他動作不受影響。 */
  cancelQueuedToy(): void;
  /** 走到貓砂盆坐一會兒再走回原位；貓不是閒著站在地板上時回 false，什麼都不做。 */
  visitLitterBox(): boolean;
  /** 立即中止走到貓砂盆或毛線球的演出，也不再等貓醒來玩（App 切到背景、開啟減少動態）；沒在演出時不做事。 */
  cancelLitterVisit(): void;
  /** 貓目前的位置能不能走、能不能跳，以及到得了哪些地方。 */
  affordances(): HomeAffordances;
  dispose(): void;
}

/** 跳躍階段的姿勢：站立骨架加上對應的局部動作。 */
function poseOfJump(phase: JumpPhase): HomePose {
  const localMotionIndex = LOCAL_MOTION_INDEX_MAP[phase === 'landing_squash' ? 'land_squash' : phase];
  return {
    key: phase,
    isSleeping: false,
    motion: 'jump',
    stopNow: true,
    iconId: null,
    rive: { coreAnimIndex: ANIM_IDLE, localMotionIndex, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
  };
}

/** 走到貓砂盆或毛線球途中的姿勢，與閒置走路、坐下相同。 */
const visitPose = (animationId: 'walk' | 'sit' | 'idle'): HomePose =>
  resolveHomePose(
    {
      decision: { animationId, tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 },
      display: { isSleeping: false, isHealthCritical: false },
      startedAt: 0,
      endsAt: null,
      motionIntent: animationId === 'walk' ? 'walk' : 'hold',
    },
    'IDLE_AND_PATROL',
    0,
    ANIM_IDLE,
    { canWalk: true, canJump: false },
  ).pose;
const VISIT_WALK = visitPose('walk');
const VISIT_SIT = visitPose('sit');
const STAND = visitPose('idle');

/** 沒有睡姿、動作、尾巴與表情的站立姿勢。 */
const isPlainStanding = ({ rive }: HomePose): boolean =>
  !rive.isSleeping && rive.coreAnimIndex === ANIM_IDLE && rive.localMotionIndex === 0 && rive.tailStateIndex === 0 && rive.eyelidExprIndex === 0 && rive.mouthExprIndex === 0;

export function createHomeController(deps: HomeControllerDeps): HomeController {
  let state: HomeState = { coreAnimIndex: ANIM_IDLE, isSleeping: false, feedback: null };
  let actionTimer: unknown = null;
  let feedbackTimer: unknown = null;
  let disposed = false;
  let transition = 0;

  /** 走到貓砂盆（`go`、`sit`、`back`）或毛線球（`ball`；從坐墊等處跳下來為 `hop`）的演出；`homeX` 為出發位置。 */
  let visit: { readonly step: 'go' | 'sit' | 'back' | 'ball' | 'hop'; readonly homeX: number } | null = null;
  let visitTimer: unknown = null;
  /** 有值表示答應時貓在睡覺，要等牠醒來才過來。 */
  let callTimer: unknown = null;
  /** `dropVisit` 的次數，用來判斷等回覆期間玩家是否改做別的事。 */
  let callsDropped = 0;
  /** 結束演出、不再等貓過來玩，但不更新畫面；呼叫端接著會換成別的姿勢。回傳原本是否在演出或等待。 */
  const dropVisit = (): boolean => {
    if (visitTimer !== null) deps.clearTimer(visitTimer);
    visitTimer = null;
    if (callTimer !== null) deps.clearTimer(callTimer);
    callTimer = null;
    callsDropped++;
    const had = visit !== null || state.toyCall !== undefined;
    visit = null;
    if (state.toyCall !== undefined) state = { ...state, toyCall: undefined };
    return had;
  };

  /** 在外面問貓要不要玩，或等牠回來；`timer` 在答應後開始計時，`home` 為桌面顯示已結束。 */
  let coming: { readonly toy: HomeToyId; readonly timer: unknown; readonly home: boolean } | null = null;
  /** 不再等貓從外面回來玩。 */
  const cancelComing = (): void => {
    if (coming !== null && coming.timer !== null) deps.clearTimer(coming.timer);
    coming = null;
  };

  /** 正去 `go` 指定的地方；`perch` 有值為跳上去，否則走到 `x`；`hop` 為正從坐墊、窗台等處跳下來。 */
  let trip: { readonly to: BehaviorDestination; readonly at: number; readonly x: number; readonly perch: HomePerch['id'] | undefined; readonly hop?: boolean } | null = null;
  /** 已處理過的 `go.at`：同一趟不重走、不重複回報。 */
  let handledGo: number | null = null;
  /** 為了走去某處而起跳、還沒落地：這次落地不是跳躍決策結束。 */
  let hopping = false;
  /** 玩家最後一次點地板的位置。 */
  let tapX: number | null = null;
  const reduced = (): boolean => deps.reducedMotion?.() === true;
  /** 放棄這一趟（含還記著沒走的）：不補走、不回報。 */
  const dropTrip = (): void => {
    if (basePose?.go !== undefined) handledGo = basePose.go.at;
    trip = null;
  };
  const report = (reached: boolean): void => {
    trip = null;
    deps.onDestination?.(reached);
  };
  const destinationX = (to: BehaviorDestination, spot: FavoriteSpot | null): number | null => {
    if (to === 'toy') return BALL_PLAY_CAT_X;
    if (to === 'front') return HOME_CAT.roomCenterX;
    // 畫面旁邊：就近的一側。
    if (to === 'aside') return (motion?.roomX() ?? 0) < HOME_CAT.roomCenterX ? HOME_WALK_RANGE.left : HOME_WALK_RANGE.right;
    if (to === 'bowl' || spot === 'bowl') return BOWL_CAT_X;
    if (spot === 'door') return HOME_DOOR_CAT_X;
    return to === 'tap' ? tapX : null;
  };
  /** 目前姿勢要求走去某處時出發；走不了就回報。跳躍或貓砂盆演出中先不處理。 */
  const startTrip = (): void => {
    const go = basePose?.go;
    if (go === undefined || disposed) return;
    if (trip?.at === go.at) {
      if (reduced() || (trip.perch === undefined && basePose?.motion === 'hold')) report(false);
      return;
    }
    if (handledGo === go.at || visit !== null) return;
    if (!isFree() || !visible || state.toyCall !== undefined || motion?.isHeld() === true) {
      dropTrip();
      return;
    }
    if (jumpPose !== null) return;
    handledGo = go.at;
    if (motion === null || deps.applyPose === undefined || reduced() || basePose?.motion === 'hold') {
      report(false);
      return;
    }
    const spot = go.to === 'favorite' ? (deps.favoriteSpot?.() ?? null) : null;
    const perch = spot === null ? undefined : SPOT_PERCH[spot];
    if (perch !== undefined) {
      if (motion.platformId() === perch) {
        report(true);
        return;
      }
      trip = { to: go.to, at: go.at, x: 0, perch };
      stoppingPose = null;
      motion.setMode('hold');
      const next = nextHop(perch);
      if (next !== null && motion.hopTo(next)) hopping = true;
      else report(false);
      return;
    }
    const x = destinationX(go.to, spot);
    if (x === null) {
      report(false);
      return;
    }
    trip = { to: go.to, at: go.at, x, perch };
    stoppingPose = null;
    if (motion.platformId() !== 'home-floor') {
      trip = { ...trip, hop: true };
      motion.setMode('hold');
      if (motion.hopToFloor(x)) hopping = true;
      else report(false);
      return;
    }
    const start = motion.walkTo(x); // 起步時就會回報側走
    if (start !== 'walking') report(start === 'there');
  };
  /** 往 `perch` 的下一跳；層板從地板一次跳不到，經窗台。跳不到回傳 null。 */
  const nextHop = (perch: HomePerch['id']): HomePerch['id'] | null => {
    if (motion?.canHopTo(perch) === true) return perch;
    return perch === 'shelf' && motion?.canHopTo('sill') === true ? 'sill' : null;
  };
  const destinations = (): BehaviorDestination[] => {
    if (trip?.hop === true) return [trip.to]; // 跳下來途中仍算到得了，姿勢才不會改成站住
    if (motion === null || !visible || !isFree() || motion.isHeld() || jumpPose !== null || visit !== null || state.toyCall !== undefined || coming !== null) return [];
    if (motion.platformId() === null) return [];
    const list: BehaviorDestination[] = ['toy', 'front', 'aside', 'bowl'];
    const spot = deps.favoriteSpot?.() ?? null;
    const perch = spot === null ? undefined : SPOT_PERCH[spot];
    if (spot !== null && (perch === undefined || (motion.platformId() !== perch && nextHop(perch) !== null))) list.push('favorite');
    if (tapX !== null) list.push('tap');
    return list;
  };

  const syncMotion = (): void => {
    if (visit !== null || trip !== null) return; // 由 walkTo／hopTo 移動
    const wanted = reduced() ? 'hold' : state.pose?.motion;
    const moving = stoppingPose === null && (wanted === 'walk' || wanted === 'run');
    motion?.setMode(moving ? wanted : 'hold', stoppingPose !== null && state.pose?.key === stoppingPose.key);
  };

  /** 上一次通知時正在動的玩具與次數；開始動或重新丟出的那一刻出聲。 */
  let heardToy: HomeToyId | null = null;
  let heardRuns = state.toyRuns ?? 0;
  let wasPlaying = false;
  const emit = (patch: Partial<HomeState>): void => {
    state = { ...state, ...patch };
    const toy = movingToy(state);
    const runs = state.toyRuns ?? 0;
    if (toy !== heardToy || runs !== heardRuns) {
      heardToy = toy;
      heardRuns = runs;
      if (toy !== null) deps.onSfx?.(toy === 'yarn' ? 'sfx_ball_toss' : 'sfx_feather_wand');
    }
    const isPlayingToy = playingToy(state) !== null;
    if (isPlayingToy && !wasPlaying) deps.onCat?.('sfx_cat_play_invite');
    wasPlaying = isPlayingToy;
    if (!isFree()) {
      dropVisit();
      dropTrip();
    }
    syncMotion();
    deps.onChange(state);
  };

  const clearAction = (): void => {
    if (actionTimer !== null) deps.clearTimer(actionTimer);
    actionTimer = null;
  };
  const clearFeedbackTimer = (): void => {
    if (feedbackTimer !== null) deps.clearTimer(feedbackTimer);
    feedbackTimer = null;
  };

  const showFeedback = (text: string, ms: number): void => {
    clearFeedbackTimer();
    emit({ feedback: text });
    const h = deps.setTimer(() => {
      if (feedbackTimer !== h) return;
      feedbackTimer = null;
      emit({ feedback: null });
    }, ms);
    feedbackTimer = h;
  };

  const safe = async (p: () => Promise<unknown>): Promise<void> => {
    try {
      await p();
    } catch (e) {
      if (!disposed) showFeedback(`動作失敗：${e instanceof Error ? e.message : String(e)}`, SLEEP_BLOCK_MS);
    }
  };

  // Dispatch the first write immediately. A later command cannot reach the
  // native VM until the previous write and its readback have settled.
  let pending: Promise<void> | null = null;
  const enqueue = (write: () => Promise<unknown>): Promise<void> => {
    const run = () => disposed ? Promise.resolve() : safe(write);
    const job = pending ? pending.then(run) : run();
    pending = job;
    return job.finally(() => {
      if (pending === job) pending = null;
    });
  };

  let basePose: HomePose | null = null;
  /** 跳躍途中的姿勢；落地恢復後為 null。 */
  let jumpPose: HomePose | null = null;
  /** 走路正在減速：停穩前維持走路的樣子，再換成 basePose（#291）。 */
  let stoppingPose: HomePose | null = null;
  /** 走完、放棄或正要用跳的時，帶 `go` 的姿勢不能原地踏步，改站著。 */
  const settledBase = (): HomePose | null =>
    basePose?.go !== undefined && (trip === null || trip.perch !== undefined || trip.hop === true) ? { ...STAND, iconId: basePose.iconId } : basePose;
  const shownPose = (): HomePose | null =>
    jumpPose ?? (visit === null ? stoppingPose ?? settledBase() : { ...(visit.step === 'sit' ? VISIT_SIT : VISIT_WALK), iconId: basePose?.iconId ?? null });
  /** 跳躍途中按了睡覺，落地後執行。 */
  let sleepOnLanding = false;
  /** 跳躍途中選的玩具，落地後用它玩。 */
  let toyOnLanding: HomeToyId | null = null;
  /** 摸頭、戳或玩耍結算中的次數。 */
  let settlingCount = 0;
  /** 舞台目前停在姿勢上，播動作前須先離開。 */
  let poseOnStage = false;
  /** 舞台上最後套用的姿勢。 */
  let applied: HomePose | null = null;
  let turnDir = 0;
  /** 側走要顯示的值；null 表示不在側走。寫入排隊時只留最新的一筆。 */
  let sideWanted: SideWalkView | null = null;
  let sideQueued = false;
  /** 舞台目前停在側走動作上。 */
  let sideOnStage = false;
  /** 舞台是單純的站立，可以直接接側走；否則要先離開原本的動作或姿勢。 */
  let stageStanding = false;
  /** 排隊中的 `rest` 數量。 */
  let restsQueued = 0;
  let visible = false;
  /** 曾顯示首頁、現在離開（放養中）。 */
  let away = false;
  /** 舞台已載入；離開首頁後要等重新載入。 */
  let stageReady = false;
  const writeTurn = async (): Promise<void> => {
    if (poseOnStage && applied !== null && applied.motion !== 'hold') await deps.turn?.(turnDir);
  };
  const motion = deps.motion === undefined ? null : createHomeMotion({
    ...deps.motion,
    sideWalk: () => deps.setSideWalk !== undefined && deps.motion?.sideWalk?.() === true,
    onSideWalk: (view) => {
      sideWanted = view;
      if (sideQueued) return;
      sideQueued = true;
      void enqueue(writeSide);
    },
    onTurn: (value) => {
      turnDir = value;
      if (poseOnStage) void enqueue(writeTurn);
    },
    onJumpPhase: (phase) => {
      jumpPose = phase === null ? null : poseOfJump(phase);
      if (jumpPose !== null) {
        showPose();
        return;
      }
      const toy = toyOnLanding;
      toyOnLanding = null;
      if (sleepOnLanding) {
        sleepOnLanding = false;
        void sleep();
        return;
      }
      if (visit?.step === 'hop') {
        visit = { ...visit, step: 'ball' };
        arrive();
        return;
      }
      startTrip();
      showPose();
      if (state.toyCall !== undefined) void comeOver();
      else if (toy !== null) void play(toy);
    },
    mayJump: () => mayJump(),
    onLanded: (afterDrag) => {
      if (disposed) return;
      if (hopping) {
        // 停在窗台（中途）就接著往上跳。
        if (trip?.perch !== undefined && motion?.platformId() === 'sill' && trip.perch !== 'sill' && motion.hopTo(trip.perch)) return;
        hopping = false;
        if (trip?.perch !== undefined) {
          report(motion?.platformId() === trip.perch);
          showPose();
        } else if (trip !== null) {
          trip = { ...trip, hop: false };
          const start = motion?.walkTo(trip.x);
          if (start !== 'walking') report(start === 'there');
          showPose();
        }
        return;
      }
      if (visit?.step === 'hop') endVisit(); // 沒有跳成
      deps.onLanded?.(afterDrag);
    },
    onStopped: () => {
      if (trip !== null && trip.perch === undefined) {
        report(Math.abs((motion?.roomX() ?? 0) - trip.x) <= ARRIVE_NEAR);
        showPose();
      } else if (visit?.step === 'go') sitAtLitterBox(visit.homeX);
      else if (visit?.step === 'ball') arrive();
      else if (visit !== null) endVisit();
      else if (stoppingPose !== null) enterBasePose();
    },
  });
  const isFree = (): boolean => state.coreAnimIndex === ANIM_IDLE && actionTimer === null && !state.isSleeping && state.hissing !== true;
  const mayJump = (): boolean => !reduced() && !(hopping && trip === null) && isFree() && settlingCount === 0 && (visit === null || visit.step === 'hop') && motion?.isHeld() !== true;
  const canDrag = (): boolean =>
    !disposed && motion !== null && visible && stageReady && isFree() && settlingCount === 0 && state.pose?.isSleeping !== true && state.pose?.reaction === undefined;
  /** 沒有互動時，把目前姿勢（跳躍優先）送到畫面與舞台。 */
  const showPose = (): void => {
    if (disposed || basePose === null || deps.applyPose === undefined || !isFree()) return;
    emit(restState());
    void queueRest();
  };
  /** 換成目前決策的姿勢；決策是跳躍時開始跳。 */
  const enterBasePose = (): void => {
    stoppingPose = null;
    startTrip();
    showPose();
    if (basePose?.motion === 'jump') {
      if (jumpPose === null) hopping = false; // 還沒起跳就換成跳躍決策
      if (motion !== null && mayJump()) motion.jump();
      else deps.onLanded?.(false);
    }
    void comeOver();
  };
  /** 結束或中止演出與等待，換回目前決策的姿勢；走到一半就停在原地。 */
  const endVisit = (): void => {
    const visiting = visit !== null;
    if (!dropVisit()) return;
    if (visiting) enterBasePose();
    else emit({});
  };
  /** 貓閒著時走去 `x`；去貓砂盆只在 `calm` 時，去玩球時會打斷任何待機動作，也會從坐墊等處跳下來。`blocked`＝現在不能走，什麼都沒變。 */
  const startVisit = (step: 'go' | 'ball', x: number): 'walking' | 'there' | 'blocked' => {
    if (motion === null || !canDrag() || deps.applyPose === undefined || jumpPose !== null || basePose?.idle === undefined) return 'blocked';
    if (step === 'go' && basePose.idle !== 'calm') return 'blocked';
    dropVisit();
    dropTrip();
    const homeX = motion.roomX();
    if (step === 'ball') {
      visit = { step: 'hop', homeX };
      if (motion.hopToFloor(x)) {
        stoppingPose = null;
        return 'walking';
      }
    }
    visit = { step, homeX }; // 起步時就會回報側走
    const start = motion.walkTo(x);
    if (start === 'blocked') visit = null;
    else stoppingPose = null;
    return start;
  };
  const sitAtLitterBox = (homeX: number): void => {
    visit = { step: 'sit', homeX };
    showPose();
    const h = deps.setTimer(() => {
      if (visitTimer !== h) return;
      visitTimer = null;
      visit = { step: 'back', homeX };
      if (motion?.walkTo(homeX) === 'walking') showPose();
      else endVisit();
    }, LITTER_SIT_MS);
    visitTimer = h;
  };
  const leaveSide = async (): Promise<void> => {
    sideOnStage = false;
    await deps.setSideWalk?.(null);
  };
  /** 離開側面與姿勢，回到站立；呼叫端接著會播動作。 */
  const leavePose = async (): Promise<void> => {
    if (sideOnStage) await leaveSide();
    stageStanding = false;
    if (!poseOnStage) return;
    poseOnStage = false;
    await deps.applyPose?.(null);
  };
  const showSide = async (): Promise<void> => {
    if (!sideOnStage && !stageStanding) await deps.applyPose?.(null);
    if (sideWanted === null) return; // 等待期間已離開側面，由後面排隊的寫入處理
    stageStanding = true;
    sideOnStage = true;
    poseOnStage = true;
    applied = null; // 側走期間不寫轉身
    await deps.setSideWalk?.(sideWanted);
  };
  const writeSide = async (): Promise<void> => {
    sideQueued = false;
    if (sideWanted !== null) {
      await showSide();
      return;
    }
    await (sideOnStage ? leaveSide() : undefined);
    // 途中變成不能側走時沒有別人會補寫姿勢；上面至少等一輪，讓同時發生的停步先排進來。
    if (sideWanted === null && restsQueued === 0 && isFree()) await rest();
  };
  /** 回到沒互動時的樣子；排隊期間若又開始互動就不寫。 */
  const rest = async (): Promise<void> => {
    if (basePose === null || deps.applyPose === undefined) {
      await deps.apply(ANIM_IDLE);
      return;
    }
    if (!isFree()) return;
    if (sideWanted !== null) {
      if (!sideOnStage) await showSide();
      return;
    }
    if (sideOnStage) await leaveSide();
    poseOnStage = true;
    applied = shownPose() ?? basePose;
    stageStanding = isPlainStanding(applied);
    await deps.applyPose(applied);
    await writeTurn();
  };
  const queueRest = (): Promise<void> => {
    restsQueued++;
    return enqueue(async () => {
      restsQueued--;
      await rest();
    });
  };
  const restState = (): Partial<HomeState> => (basePose !== null && deps.applyPose !== undefined ? { pose: shownPose() ?? basePose } : {});

  const playTimed = async (index: number, ms: number, region?: TouchRegion): Promise<void> => {
    if (state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null) return; // 播放中：忽略
    emit({ coreAnimIndex: index, region, pose: undefined });
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      emit({ coreAnimIndex: ANIM_IDLE, region: undefined, ...restState() });
      void queueRest();
    }, ms);
    actionTimer = h;
    await enqueue(async () => {
      await leavePose();
      await (region ? deps.apply(index, region) : deps.apply(index));
    });
  };

  const startHiss = async (): Promise<void> => {
    // 連戳可能落在摸摸／吃飯動畫播放中：中斷該動畫，舞台主軌先回 idle 再進哈氣。
    const interrupted = state.coreAnimIndex !== ANIM_IDLE;
    if (actionTimer !== null) deps.clearTimer(actionTimer);
    actionTimer = null;
    emit({ coreAnimIndex: ANIM_IDLE, hissing: true, region: undefined, pose: undefined });
    if (interrupted) void enqueue(() => deps.apply(ANIM_IDLE));
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      // 先排結束哈氣再更新狀態：更新後可能立刻起步側走，要排在後面。
      void enqueue(async () => {
        await deps.setHissing?.(false);
        if (basePose !== null && deps.applyPose !== undefined) await rest();
      });
      emit({ hissing: false, ...restState() });
    }, HISS_MS);
    actionTimer = h;
    await enqueue(async () => {
      await leavePose();
      await deps.setHissing?.(true);
    });
  };

  /** 玩家按了睡覺；貓自己睡著時不擋，由 Game Core 決定會不會醒。 */
  const blockedBySleep = (): boolean => {
    if (!state.isSleeping) return false;
    showFeedback(SLEEPING_BLOCK_FEEDBACK, SLEEP_BLOCK_MS);
    return true;
  };

  /** 結算一次互動；失敗只顯示提示並回 null（該次互動不生效，不播動畫）。 */
  const settle = async (kind: InteractKind, headTap?: HeadTap, once = false): Promise<InteractOutcome | null> => {
    const animated = kind === 'pet' || kind === 'poke' || kind === 'play';
    // 走到球旁準備玩時不換姿勢，直接接玩耍。
    if ((animated || kind === 'eat' || kind === 'water') && !(kind === 'play' && visit?.step === 'ball')) {
      cancelComing();
      endVisit();
    }
    if (deps.interact === undefined) return { ok: true, hiss: false };
    if (animated) settlingCount++;
    let r: InteractOutcome;
    try {
      r = await deps.interact(kind, headTap, once);
    } catch (e) {
      r = { ok: false, message: e instanceof Error ? e.message : String(e) };
    } finally {
      if (animated) settlingCount--;
    }
    if (disposed) return null;
    if (!r.ok) {
      if (r.message !== '') showFeedback(r.message, NOTICE_MS); // 空訊息＝session 已停用
      return null;
    }
    if (r.care !== undefined && r.care.reward > 0) showFeedback(rewardFeedback(r.care.reward), NOTICE_MS);
    return r;
  };

  /** 補滿；`empty` 先倒掉舊的，倒不掉就不補。 */
  const runBowl = async (bowl: BowlKind, action: BowlAction): Promise<void> => {
    if (action === 'empty' && (await settle(bowl === 'food' ? 'empty_food' : 'empty_water')) === null) return;
    const r = await settle(bowl === 'food' ? 'eat' : 'water');
    if (r !== null && r.ok && r.care?.bowl === 'filled') deps.onSfx?.(bowl === 'food' ? 'sfx_pour_kibble' : 'sfx_pour_water');
    // 貓在外面時碗邊沒有貓。
    if (r !== null && r.ok && r.cue !== undefined && !away && (deps.outing?.phase() ?? 'home') === 'home') deps.onCat?.(r.cue);
    if (r === null || !r.ok || r.care === undefined || r.care.reward > 0) return; // 獎勵提示優先
    const text = bowlFeedback(bowl, r.care);
    if (text !== null) showFeedback(text, FEEDBACK_MS);
  };
  const setDoor = async (locked: boolean): Promise<void> => {
    if (disposed) return;
    const r = await settle(locked ? 'lock_door' : 'unlock_door');
    if (r === null || disposed) return;
    if (!locked) deps.onSfx?.('sfx_cat_door_open');
    // 切換後的短暫說明：Manager 建議、PO 尚未確認（D-370-06）；移除時刪這一行與 DOOR_NOTICE。
    showFeedback(locked ? DOOR_NOTICE.locked : DOOR_NOTICE.unlocked, DOOR_NOTICE.ms);
  };
  const changeBowl = async (bowl: BowlKind, action: BowlAction): Promise<void> => {
    if (disposed || (!away && blockedBySleep())) return; // 放養畫面沒有「叫醒」，不受首頁的睡覺影響
    if (deps.needsBowlConfirm?.(bowl, action) === true) {
      emit({ bowlPanel: { bowl, confirm: action }, litterBoxOpen: undefined });
      return;
    }
    await runBowl(bowl, action);
  };

  /** 摸頭或玩耍結算中：還沒回覆前再按一律忽略，不重複結算。 */
  let settling = false;
  const settleOnce = async (kind: 'pet' | 'play', headTap?: HeadTap): Promise<InteractOutcome | null> => {
    if (settling) return null;
    settling = true;
    try {
      return await settle(kind, headTap, true);
    } finally {
      settling = false;
    }
  };

  /** 動作播放中：控制器自己播的，或照決策播放的互動。 */
  const isPlaying = (): boolean => state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null || state.pose?.reaction === 'interaction';

  const sleep = async (): Promise<void> => {
    if (disposed || state.isSleeping) return;
    cancelComing();
    if (jumpPose !== null) {
      sleepOnLanding = true;
      return;
    }
    const wasHissing = state.hissing === true;
    clearAction();
    const generation = ++transition;
    emit({ coreAnimIndex: ANIM_SLEEP, isSleeping: true, region: undefined, pose: undefined, ...(wasHissing ? { hissing: false } : {}) });
    await enqueue(async () => {
      if (wasHissing) await deps.setHissing?.(false);
      await leavePose();
      await deps.apply(ANIM_SLEEP);
      if (!disposed && transition === generation) await deps.setSleeping(true);
    });
  };

  /** 跳躍途中不玩，落地後再拿出玩具；被玩家拎著時忽略。 */
  const waitForLanding = (toy: HomeToyId): boolean => {
    if (jumpPose === null) return false;
    if (motion?.isHeld() !== true) toyOnLanding = toy;
    return true;
  };
  /** 貓開始玩：結算並播玩耍。 */
  const startPlay = async (toy: HomeToyId): Promise<void> => {
    state = { ...state, toy }; // 結算途中就可能照決策開始播放，先記住玩具
    const r = await settleOnce('play');
    if (disposed) return;
    if (r === null || (r.ok && r.shown === true)) {
      if (visit?.step === 'ball') endVisit();
      return;
    }
    await playTimed(ANIM_PLAY, PLAY_MS);
  };
  let toyTimer: unknown = null;
  /** 玩具從頭動一次。 */
  const moveToy = (toy: HomeToyId): void => {
    if (toyTimer !== null) deps.clearTimer(toyTimer);
    emit({ toyMoving: toy, toyRuns: (state.toyRuns ?? 0) + 1 });
    toyTimer = deps.setTimer(() => {
      toyTimer = null;
      if (!disposed) emit({ toyMoving: undefined });
    }, PLAY_MS);
  };
  /** 走到球旁：球再滾一次，開始玩。 */
  const arrive = (): void => {
    const toy = state.toyCall ?? DEFAULT_HOME_TOY;
    moveToy(toy);
    void startPlay(toy);
  };
  let endScoop: (() => void) | null = null;
  const stopScoop = (): void => endScoop?.();
  /** 貓砂鏟擺動一輪；擺完、關掉選單或離開畫面時結束，一併收起選單。 */
  const scoop = (from: LitterBoxView): Promise<void> =>
    new Promise((resolve) => {
      const timer = deps.setTimer(stopScoop, SCOOP_SWING_MS);
      endScoop = () => {
        endScoop = null;
        deps.clearTimer(timer);
        emit({ scooping: undefined, litterBoxOpen: undefined });
        resolve();
      };
      emit({ scooping: from });
    });
  /** 貓答應後過來玩；跳躍中，或睡著答應後還沒醒好、還在播別的動作時先等，落地或換姿勢時再試。 */
  const comeOver = async (): Promise<void> => {
    const toy = state.toyCall;
    if (toy === undefined || visit?.step === 'ball' || visit?.step === 'hop' || jumpPose !== null) return;
    if (callTimer !== null && (settling || isPlaying() || basePose?.isSleeping === true || basePose?.reaction === 'waking')) return;
    if (toy === 'yarn' && deps.reducedMotion?.() !== true) {
      const start = startVisit('ball', BALL_PLAY_CAT_X);
      if (start === 'walking') {
        state = { ...state, toyCall: toy };
        showPose();
        return;
      }
      if (start === 'there') dropVisit(); // 已經在球旁，不換姿勢
    }
    endVisit();
    await startPlay(toy);
  };
  /** 丟出玩具，由 Game Core 決定貓要不要玩；失敗時不玩。 */
  const askToy = async (throwToy: () => Promise<ToyThrowOutcome>): Promise<ToyThrowOutcome> => {
    asking = true;
    try {
      return await throwToy();
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e) };
    } finally {
      asking = false;
    }
  };
  /** 正在問貓要不要玩。 */
  let asking = false;
  /** 清掉出門前留下的動作與姿勢，把貓放在門口；此時首頁沒有畫貓，舞台之後會重建。 */
  const resetAtDoor = (): void => {
    dropVisit();
    clearAction();
    transition++;
    sleepOnLanding = false;
    toyOnLanding = null;
    stoppingPose = null;
    trip = null;
    hopping = false;
    basePose = null; // 舊姿勢不算，等回家後的新姿勢
    motion?.placeOnFloor(HOME_DOOR_CAT_X);
    emit({ coreAnimIndex: ANIM_IDLE, isSleeping: false, hissing: false, region: undefined, pose: undefined });
  };
  /** 貓從外面回來，首頁、舞台與新姿勢都到齊就過來玩；還缺就不做事，下一項到時再試。 */
  const enterFromDoor = (): void => {
    if (coming === null || !coming.home || !visible || !stageReady || basePose === null) return;
    const { toy, timer } = coming;
    coming = null;
    callTimer = timer; // 沿用答應時的期限
    emit({ toyCall: toy });
    void comeOver();
  };
  /** 貓在外面時丟玩具；不看首頁留下的睡覺狀態。 */
  const playOutside = async (toy: HomeToyId, outing: HomeOuting): Promise<void> => {
    if (asking) return;
    if (toy === 'yarn') moveToy(toy);
    const asked = { toy, timer: null, home: false };
    coming = asked;
    const r = await askToy(() => outing.throwToy());
    const wanted = coming === asked; // 等回覆時沒有取消
    if (wanted) coming = null;
    if (!r.ok || !r.joined) {
      if (disposed) return;
      if (r.ok && r.hiss) deps.onCat?.('sfx_cat_angry'); // 正在生氣：不回來，但會回應一聲
      if (r.ok) showFeedback(TOY_AWAY_FEEDBACK, FEEDBACK_MS);
      else if (r.message !== '') showFeedback(r.message, NOTICE_MS);
      return;
    }
    if (!disposed) {
      resetAtDoor();
      if (wanted) {
        const giveUp = (): void => {
          coming = null;
          endVisit();
        };
        coming = { toy, timer: deps.setTimer(giveUp, TOY_CALL_MS), home: false };
      }
    }
    const trip = coming;
    let home = false;
    try {
      if (r.stay === undefined) throw new Error('沒有回家時間');
      home = await outing.bringHome(r.stay);
    } catch (e) {
      if (!disposed) showFeedback(`動作失敗：${e instanceof Error ? e.message : String(e)}`, NOTICE_MS);
    }
    if (trip === null || coming !== trip) return; // 已取消或等太久
    if (!home) {
      cancelComing();
      return;
    }
    coming = { ...trip, home };
    enterFromDoor();
  };
  const play = async (toy: HomeToyId = DEFAULT_HOME_TOY): Promise<void> => {
    if (disposed || coming !== null) return;
    const where = deps.outing?.phase() ?? 'home';
    if (where === 'busy') return;
    if (where === 'out' && deps.outing !== undefined) return playOutside(toy, deps.outing);
    if (blockedBySleep()) return;
    // 貓正要過來、結算、播放或哈氣中：忽略，不重複結算，也不換玩具
    if (state.toyCall !== undefined || waitForLanding(toy)) return;
    if (asking || settling || isPlaying()) return;
    if (toy === 'yarn') moveToy(toy); // 毛線球丟出去一定滾
    const calls = callsDropped;
    const slept = basePose?.isSleeping === true;
    const r: ToyThrowOutcome = deps.throwToy === undefined ? { ok: true, joined: true, situation: 'awake', hiss: false } : await askToy(deps.throwToy);
    if (disposed) return;
    if (!r.ok) {
      if (r.message !== '') showFeedback(r.message, NOTICE_MS);
      return;
    }
    if (r.hiss) {
      deps.onCat?.('sfx_cat_angry');
      if (state.hissing !== true && !state.isSleeping && jumpPose === null) await startHiss();
      return;
    }
    if (!r.joined) {
      if (toy !== 'yarn') moveToy(toy);
      return;
    }
    if (callsDropped !== calls) return; // 等回覆時玩家已改做別的事
    const waking = slept || r.situation === 'asleep';
    if (!waking && (settling || isPlaying() || basePose?.isSleeping === true)) return; // 等回覆時貓已在做別的事或睡著
    if (waking) deps.onCat?.('sfx_cat_wake_up');
    emit({ toyCall: toy });
    if (waking) callTimer = deps.setTimer(endVisit, TOY_CALL_MS);
    await comeOver();
  };

  return {
    getState: () => state,
    async pet(region) {
      if (disposed || blockedBySleep() || jumpPose !== null) return;
      // 點身體下半部（摸背 back 或尾巴 tail）走 PokePet，點頭走 PetCat；哈氣與否完全依 Game Core 行為決策（D-263-37）。
      const poke = region !== undefined && mapTouchToStimulus(region, 0).type === 'PokePet';
      const busy = settling || isPlaying();
      if (!poke && busy && region === undefined) return; // 摸頭播放中：忽略，不結算（連戳則逐次結算）
      const headTap = region === undefined ? undefined : busy ? 'busy' : 'free';
      const r = await (poke ? settle('poke') : busy ? settle('pet', headTap) : settleOnce('pet', headTap));
      if (r === null || disposed) return;
      if (r.ok && r.cue !== undefined) deps.onCat?.(r.cue);
      if (poke && r.ok && r.hiss && state.hissing !== true) {
        await startHiss();
        return;
      }
      if (r.ok && r.shown === true) return;
      await playTimed(ANIM_PET, PET_MS, region);
    },
    play,
    eat: () => changeBowl('food', 'fill'),
    sleep,
    async wake() {
      if (disposed || !state.isSleeping) return;
      clearAction();
      const generation = ++transition;
      // 與結束哈氣相同，先排叫醒再更新狀態。
      const written = enqueue(async () => {
        await deps.setSleeping(false);
        if (!disposed && transition === generation && state.coreAnimIndex === ANIM_IDLE) await rest();
      });
      emit({ coreAnimIndex: ANIM_IDLE, isSleeping: false, ...restState() });
      deps.onCat?.('sfx_cat_wake_up');
      await written;
    },
    water: () => changeBowl('water', 'fill'),
    setDoor,
    tapBowl(bowl) {
      if (disposed) return;
      emit({ bowlPanel: state.bowlPanel?.bowl === bowl ? undefined : { bowl, confirm: null }, litterBoxOpen: undefined });
    },
    async pressBowl(button) {
      const panel = state.bowlPanel;
      if (disposed || panel === undefined) return;
      emit({ bowlPanel: undefined });
      if (button === 'fill' || button === 'empty') await changeBowl(panel.bowl, button);
      else if (button === 'confirm' && panel.confirm !== null) await runBowl(panel.bowl, panel.confirm);
    },
    tapLitterBox() {
      if (disposed || endScoop !== null) return;
      emit({ litterBoxOpen: state.litterBoxOpen === true ? undefined : true, bowlPanel: undefined });
    },
    async pressLitterBox(button) {
      if (disposed || state.litterBoxOpen !== true) return;
      if (endScoop !== null) {
        if (button === 'close') stopScoop();
        return;
      }
      const from = button === 'clean' && deps.reducedMotion?.() !== true ? (deps.litterBox?.() ?? null) : null;
      const scooped = from === null ? undefined : scoop(from);
      if (scooped === undefined) emit({ litterBoxOpen: undefined });
      if (button !== 'clean') return;
      const r = await settle('clean_litter_box');
      if (r === null) stopScoop(); // 沒清成，不必擺完
      await scooped;
      if (disposed || r === null || !r.ok || r.care === undefined) return;
      const text = litterBoxFeedback(r.care);
      if (text !== null) showFeedback(text, FEEDBACK_MS);
    },
    syncStage() {
      stageReady = true;
      const written = enqueue(async () => {
        // 舞台剛重建，沒有任何姿勢
        poseOnStage = false;
        sideOnStage = false;
        stageStanding = state.pose !== undefined;
        if (state.pose !== undefined) {
          await rest();
          return;
        }
        const { coreAnimIndex, region, isSleeping } = state;
        await deps.apply(coreAnimIndex, region);
        if (!disposed) await deps.setHissing?.(state.hissing === true);
        if (!disposed) await deps.setSleeping(isSleeping);
      });
      enterFromDoor();
      return written;
    },
    setBasePose(pose) {
      if (disposed) return;
      if (pose.go === undefined) handledGo = null; // 上一趟結束了；下一趟的開始時間可能相同
      if (visit !== null) {
        const iconChanged = basePose?.iconId !== pose.iconId;
        basePose = pose;
        if (pose.idle === undefined) endVisit();
        else {
          // 其他閒置動作先記住，走回原位後才換；這次的跳躍不跳。
          if (iconChanged) emit(restState());
          if (pose.motion === 'jump') deps.onLanded?.(false);
        }
        return;
      }
      // 減速中改為要立即停住時，姿勢相同也要處理。
      if (basePose?.key === pose.key && !(pose.stopNow && stoppingPose !== null)) {
        const iconChanged = basePose.iconId !== pose.iconId;
        basePose = pose;
        if (!iconChanged) return;
        // 只有圖示變了：更新畫面，不重寫舞台，也不影響走路與跳躍。
        if (stoppingPose !== null) stoppingPose = { ...stoppingPose, iconId: pose.iconId };
        if (state.pose !== undefined && jumpPose === null) emit(restState());
        return;
      }
      const previous = shownPose();
      basePose = pose;
      if (trip !== null && pose.go?.at !== trip.at) trip = null; // 決策換了，這一趟作廢
      if (pose.reaction !== undefined && state.coreAnimIndex !== ANIM_IDLE && !state.isSleeping && deps.applyPose !== undefined) {
        clearAction();
        state = { ...state, coreAnimIndex: ANIM_IDLE, region: undefined }; // 由下面的 enterBasePose 一次更新畫面，不閃回站姿
      }
      if (previous !== null && previous.motion !== pose.motion && !pose.stopNow && isFree() && motion?.isWalking() === true) {
        if (stoppingPose !== null) return; // 已在減速，停穩後直接換成最新的姿勢
        stoppingPose = previous;
        syncMotion();
        return;
      }
      enterBasePose();
      enterFromDoor();
    },
    canDrag,
    startDrag() {
      if (!canDrag()) return false;
      cancelComing();
      dropVisit();
      dropTrip();
      hopping = false; // 放下後的落地照一般拖曳回報
      motion?.grab();
      return true;
    },
    dragBy: (dx, dy) => motion?.dragTo(dx, dy),
    endDrag: (instant, byPlayer) => motion?.drop(instant, byPlayer),
    setVisible(value) {
      away = !value;
      visible = value;
      if (!value) {
        stageReady = false;
        toyOnLanding = null;
        cancelComing();
        stopScoop();
        dropTrip();
      }
      const cut = !value && dropVisit();
      motion?.setActive(value);
      if (cut) emit(restState()); // 舞台會重建，不必補寫
      enterFromDoor();
    },
    tapFloor(roomX) {
      if (disposed || !visible || !Number.isFinite(roomX) || reduced() || state.isSleeping || motion?.isHeld() === true) return;
      if (state.bowlPanel !== undefined || state.litterBoxOpen === true || (deps.outing?.phase() ?? 'home') !== 'home') return;
      tapX = roomX;
      deps.onTapFloor?.();
    },
    cancelQueuedToy() {
      toyOnLanding = null;
      cancelComing();
    },
    visitLitterBox() {
      if (visit !== null || state.toyCall !== undefined || coming !== null) return false;
      const homeX = motion?.roomX() ?? 0;
      const start = startVisit('go', LITTER_BOX_CAT_X);
      if (start === 'blocked') return false;
      if (start === 'there') sitAtLitterBox(homeX);
      else showPose();
      return true;
    },
    cancelLitterVisit: endVisit,
    affordances() {
      const now = motion?.affordances() ?? NO_AFFORDANCES;
      if (reduced()) return { ...now, canWalk: false, canJump: false, destinations: [] };
      const canJump = now.canJump && ((jumpPose !== null && motion?.isHeld() !== true) || mayJump());
      return { ...now, canJump, destinations: destinations() };
    },
    dispose() {
      disposed = true;
      stopScoop();
      cancelComing();
      dropVisit();
      trip = null;
      if (toyTimer !== null) deps.clearTimer(toyTimer);
      motion?.dispose();
      clearAction();
      clearFeedbackTimer();
    },
  };
}
