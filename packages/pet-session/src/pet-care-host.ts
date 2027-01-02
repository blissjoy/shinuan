/**
 * 已領養貓的養成流程（手機與網頁共用同一份，#338；D-338-02）。
 *
 * 畫面只負責顯示與把平台能力（儲存、時鐘、前景事件、計時器、舞台）傳進來；建立 session、互動結算、
 * 回前景補算、前景定時推進與危急旗標推送都在這裡。
 * - 單一寫入者：取樣＋結算＋存檔依序執行，避免兩次取樣亂序而造成人為時鐘回撥。
 * - 危急與否只轉送 Game Core `display.isHealthCritical`，不以健康數值自行判斷（#188）。
 * - 雙擊頭部以點擊當下的裝置時間判斷；結算前的排隊與存檔不影響 800 ms 時間窗（#333）。
 * - `externalSave` 只有網頁提供：另一個分頁改了存檔時載入最新進度（D-338-03 (5)）。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import { createSeededRandom, favoriteSpotOf, type FavoriteSpot } from '@shinuan/game-core';
import {
  ADOPTED_STORAGE_KEY,
  buildAdoptedGameState,
  inspectAdoptedSave,
  serializeAdoptedV2,
  type AdoptedGameConfig,
  type AdoptedGameState,
  type AdoptedSaveLoad,
  type AsyncKeyValueStorage,
  type SaveClockSample,
} from './adopted-save';
import { readSnapshot } from './behavior-rive';
import type { CatDiary, DiaryHabit } from './cat-diary';
import { createDecisionPlayer, type DecisionPlayer, type PolledPose } from './decision-player';
import { createDoubleTap } from './double-tap';
import { createCriticalPusher, createForegroundTicker, createTickRunner, type TickerAppState } from './foreground-ticker';
import { SAVE_FAILED_MESSAGE, createGameSession, type GameSession, type GameSessionEvents, type HomeReturnReason, type HomeStay, type NeedsAndCoins, type SessionActionResult, type SessionAffordances, type ToyLocation, type ToySituation } from './game-session';
import { catBefore, catCueOf } from './cat-voice';
import { outcomeFromSession, type HeadTap, type InteractKind, type InteractOutcome } from './home-controller';
import { createLitterWalks, type LitterWalkStage, type LitterWalks } from './litter-walks';
import { bowlActionNeedsConfirm, homeCareView, type BowlAction, type BowlKind, type HomeCareView, type LitterBoxView } from './home-care';
import { FUTURE_SAVE_NOTICE } from './home-lock';
import { NO_AFFORDANCES, type HomeAffordances } from './home-motion';
import { resolveHomePose, type HomePose } from './home-pose';
import { keepShownNeeds } from './home-status';
import { planSessionAttach, type SessionHost, type SessionLifecycle } from './session-host';

export interface ExternalSaveDeps {
  /** 其他分頁改了領養存檔時通知；回傳取消訂閱函式。 */
  readonly subscribe: (onChange: () => void) => () => void;
  /** 貓被清除或換成另一隻（或本分頁未領養、另一頁已領養）：由平台重新載入頁面。 */
  readonly onReplaced: () => void;
}

export interface PetCareHostDeps {
  readonly config: AdoptedGameConfig;
  readonly kv: AsyncKeyValueStorage;
  readonly sampleClock: () => Promise<SaveClockSample>;
  readonly sessions: SessionHost;
  readonly lifecycle: SessionLifecycle;
  readonly appState: TickerAppState;
  readonly setInterval: (fn: () => void, ms: number) => unknown;
  readonly clearInterval: (handle: unknown) => void;
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
  readonly onNeeds: (needs: NeedsAndCoins | null) => void;
  /** 貓碗、食性與連續照顧的畫面內容；內容沒變不重複通知。 */
  readonly onCare: (care: HomeCareView | null) => void;
  /** 推給舞台；舞台尚未就緒時回 null，之後由 `resyncCritical` 重送。 */
  readonly pushCritical: (value: boolean) => Promise<unknown>;
  /** 測試工具的顯示覆寫；未提供即照 Game Core。 */
  readonly displayCritical?: (actual: boolean) => boolean;
  readonly onNotice: (text: string) => void;
  readonly onFutureLocked: (locked: boolean) => void;
  readonly log: (message: string) => void;
  /** 首頁的貓目前能不能走、能不能跳；未提供視為不可。 */
  readonly affordances?: () => HomeAffordances;
  /** 系統是否開啟減少動態效果：不走、不跳、不跑，只換靜止姿勢（PRD §8.B.5）；未提供視為未開啟。 */
  readonly reducedMotion?: () => boolean;
  readonly externalSave?: ExternalSaveDeps;
  /** 貓咪日記（PRD §8.D.1）；未提供即不記錄。 */
  readonly diary?: Pick<CatDiary, 'record' | 'recordWentOut' | 'countHabit' | 'clear'>;
}

export interface OpenAdoptedInput {
  readonly adopted: { readonly name: string; readonly kitten: KittenView };
  /** 啟動時讀到的存檔；只在第一次開啟時傳入，其餘傳 null。 */
  readonly bootSave: AdoptedSaveLoad | null;
  /** 啟動存檔對應的樣本，或新領養取不到新樣本時沿用的最近一次樣本。 */
  readonly sample: SaveClockSample;
}

/** 丟玩具的結果。`hiss`：貓正在生氣（例如睡覺一直被吵），與 `InteractOutcome` 同義。`stay`：從外面答應回家時才有。 */
export type ToyThrowOutcome =
  | { readonly ok: true; readonly joined: boolean; readonly situation: ToySituation; readonly hiss: boolean; readonly stay?: HomeStay }
  | { readonly ok: false; readonly message: string };

export interface PetCareHost {
  /** 開始前景事件、定時推進與橋接結算的訂閱；回傳的函式全部解除。 */
  start(): () => void;
  /** 進入首頁或換貓：依現況沿用、由存檔建立或新建 session。回傳的函式於離開該貓時呼叫（不停用 session）。 */
  openAdopted(input: OpenAdoptedInput): () => void;
  /** 離開領養（重置、換貓）：停用 session，等寫入結束才完成。 */
  release(): Promise<void>;
  /** 已確定不再是這隻貓（重置、換貓完成）：停用 session 後清空日記。 */
  forget(): Promise<void>;
  /** 互動結算入口；失敗（儲存失敗／時鐘回撥／存檔版本較新）回 `ok:false` 與提示文字。 */
  interact(kind: InteractKind, headTap?: HeadTap, once?: boolean): Promise<InteractOutcome>;
  /** 此操作會不會倒掉還能吃的背包食物（須先確認）。 */
  needsBowlConfirm(bowl: BowlKind, action: BowlAction): boolean;
  /** 目前的貓砂盆；還沒有照護資料為 null。 */
  litterBox(): LitterBoxView | null;
  /**
   * 玩家丟出玩具：由 Game Core 判定貓答不答應（含醒來、打擾、從外面回家）並存檔，預設貓在家。
   * 不套用陪玩；答應後，貓開始玩時再呼叫 `interact('play')`。失敗時回 `ok:false` 與提示文字，視為不玩。
   */
  throwToy(location?: ToyLocation): Promise<ToyThrowOutcome>;
  /** 立即補算到現在並寫回（回前景與冷啟動共用）。 */
  resume(): Promise<void>;
  /**
   * 首頁可見期間定時詢問 Game Core，把沒互動時的姿勢交給 `onPose`（不寫存檔）；在背景時停止、回前景立即詢問。
   * 回傳停止函式。[litter]：剛上完廁所或貓砂盆太久沒清時，讓貓走過去（#416）。
   */
  playIdle(onPose: (pose: HomePose) => void, litter?: LitterWalkStage): () => void;
  /** 首頁跳躍已結束，或沒辦法跳：結束 Game Core 的跳躍決策並立即詢問下一個動作。[afterDrag]：玩家拖曳放下後站穩，貓先站再走。 */
  finishJump(afterDrag?: boolean): void;
  /** 首頁的貓走到目的地，或到不了（§8.B.5）。貓已經在做別的事就忽略。 */
  reachDestination(reached: boolean): Promise<void>;
  /** 玩家點首頁地板（§8.B.5）；貓不過來時什麼都不變。 */
  tapFloor(): Promise<void>;
  /** 這隻貓目前最愛的位置；還沒有貓為 null。 */
  favoriteSpot(): FavoriteSpot | null;
  /** 「減少動態效果」改變時立即重新決定姿勢，走到一半也會停下。 */
  refreshPose(): void;
  /** 在背景時判定貓要不要自己出門；回 true 才由平台啟動放養。輪到時已回前景就不判定；任何失敗都回 false、不提示。 */
  checkOuting(kittenId: string, overlayPermitted: boolean): Promise<boolean>;
  /** 自己回家吃喝後，在背景時判定能不能再出門；其餘同 `checkOuting`。 */
  canGoOutAgain(kittenId: string, overlayPermitted: boolean): Promise<boolean>;
  /** 放養即將開始（平台啟動懸浮窗前等它完成）；之後的自己吃喝才算「該回家」。 */
  beginOuting(): Promise<void>;
  /** 放養中的貓已回家；以呼叫當下的時間記錄，不是目前這隻貓就忽略。回傳回家時刻與停留時間，沒有記錄為 null；不拋錯。 */
  recordHomeReturn(kittenId: string, how: HomeReturnReason): Promise<HomeStay | null>;
  /** 貓真的到了桌面：記入日記；`byItself`（自動出門、再出門）才算好奇。不是目前這隻貓就忽略。 */
  recordWentOut(kittenId: string, byItself: boolean): Promise<void>;
  syncCritical(): void;
  /** 舞台重建後清除已送達記錄並重送危急旗標。 */
  resyncCritical(): void;
  /** 重置前記下目前 session；清除存檔失敗而中止時呼叫回傳的函式還原。 */
  capture(adopted: { readonly kitten: KittenView } | null, sample: SaveClockSample): () => void;
}

/** 記入日記的小事（§8.D.1）。 */
const HABITS: Readonly<Partial<Record<string, DiaryHabit>>> = { IDLE_NAP: 'nap', IDLE_SELF_PLAY: 'self_play', IDLE_BEG: 'beg' };

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 執行期 rng 種子（D-263-10）：由時鐘樣本決定，Game Core 內不取亂數種子。 */
const runtimeRng = (wallMs: number) => createSeededRandom(`runtime-${Math.max(0, Math.floor(wallMs)).toString(36)}`);

export function createPetCareHost(deps: PetCareHostDeps): PetCareHost {
  const { sessions, lifecycle, log } = deps;
  const external = deps.externalSave;
  let shown: NeedsAndCoins | null = null;
  let futureLocked = false;
  let care: HomeCareView | null = null;
  let idlePlayer: DecisionPlayer | null = null;
  let litterWalks: LitterWalks | null = null;
  let openKittenId: string | null = null;
  /** 跳躍已結束但還沒讓 Game Core 知道；失敗時下次詢問再試。 */
  let jumpDone = false;
  /** 剛被玩家放下、還沒讓 Game Core 知道的那隻貓；失敗時下次詢問再試。 */
  let putDownIn: GameSession | null = null;
  /** 本頁最後讀寫的存檔原文；undefined 表示本頁尚未寫入成功，空字串表示開啟時已有存檔但未比對過。 */
  let knownText: string | undefined;

  const kv: AsyncKeyValueStorage =
    external === undefined
      ? deps.kv
      : {
          getItem: (key) => deps.kv.getItem(key),
          removeItem: (key) => deps.kv.removeItem(key),
          setItem: async (key, value) => {
            await deps.kv.setItem(key, value);
            if (key === ADOPTED_STORAGE_KEY) knownText = value;
          },
        };

  let chain: Promise<unknown> = Promise.resolve();
  const runSerial = <T>(job: () => Promise<T>): Promise<T> => {
    const p = chain.then(job, job);
    chain = p.catch(() => undefined);
    return p;
  };

  const showNeeds = (next: NeedsAndCoins | null): void => {
    shown = next;
    deps.onNeeds(next);
  };
  const setLocked = (locked: boolean): void => {
    futureLocked = locked;
    deps.onFutureLocked(locked);
  };

  const pusher = createCriticalPusher(deps.pushCritical, (e) => log(`危急旗標推送失敗：${errorText(e)}`));
  const syncCritical = (): void => {
    const sess = sessions.getSession();
    if (sess === null) return;
    // 讀 getViewModel() 的同步例外也不得成為未處理 rejection。
    try {
      const actual = sess.getEngine().getViewModel().display.isHealthCritical;
      void pusher.sync(deps.displayCritical?.(actual) ?? actual).catch(() => undefined);
    } catch (e) {
      log(`讀取危急旗標失敗：${errorText(e)}`);
    }
  };
  const showCare = (sess: GameSession | null, sample: SaveClockSample): void => {
    const next = sess === null ? null : homeCareView(sess.getEngine(), deps.config, sample.wallMs, sample.timezoneOffsetMinutes);
    if (JSON.stringify(next) === JSON.stringify(care)) return;
    care = next;
    deps.onCare(care);
  };
  const showSession = (sess: GameSession, sample: SaveClockSample): void => {
    showNeeds(sess.getNeedsAndCoins());
    showCare(sess, sample);
    syncCritical();
  };

  /** 上次計入日記的小事；同一件事會被詢問很多次。 */
  let countedHabit = '';
  /** 只計首頁的；放養中由懸浮窗那邊計。 */
  const noteHabit = (sess: GameSession): void => {
    if (idlePlayer === null || deps.diary === undefined) return;
    const { activeVariant, activeStartedAt } = sess.getEngine().getBehaviorState();
    const habit = HABITS[activeVariant ?? ''];
    if (habit === undefined) return;
    const petId = sess.getEngine().getState().pet.id;
    const key = JSON.stringify([petId, habit, activeStartedAt]);
    if (key === countedHabit) return;
    countedHabit = key;
    void deps.diary.countHabit(petId, habit).catch((e: unknown) => log(`日記計次失敗：${errorText(e)}`));
  };

  /** 首頁的貓現在能去哪裡；首頁沒開著（含貓在外面）時不帶，Game Core 視為全部不可。 */
  const homeCaps = (): SessionAffordances | undefined => {
    if (idlePlayer === null) return undefined;
    const able = deps.affordances?.() ?? NO_AFFORDANCES;
    return deps.reducedMotion?.() === true ? { ...able, canWalk: false, canJump: false, destinations: [] } : able;
  };

  /** 已告知這次前景的 session；同一次前景只告知一次。 */
  let foregroundIn: GameSession | null = null;
  /** 放養已開始，貓還沒回來。 */
  let outing = false;
  const enterForeground = (sess: GameSession, sample: SaveClockSample): void => {
    if (outing || sess === foregroundIn || deps.appState.currentState === 'background') return;
    foregroundIn = sess;
    sess.getEngine().setForeground(sample.wallMs);
  };
  const leaveForeground = (): void => {
    foregroundIn = null;
    sessions.getSession()?.getEngine().setForeground(null);
  };

  /** 出門以懸浮窗實際開啟為準（`recordWentOut`），避免啟動失敗仍記出門。 */
  const noteEvents = (petId: string) => (events: GameSessionEvents): void => {
    void deps.diary?.record(petId, events.filter((e) => e.type !== 'PetWentOut'));
  };

  const attach = (initialState: AdoptedGameState, sample: SaveClockSample, kitten: KittenView): void => {
    const petId = kitten.kitten.kittenId;
    const sess = sessions.ensure(petId, () =>
      createGameSession({ config: deps.config, initialState, kitten, kv, rng: runtimeRng(sample.wallMs), initialSample: sample, log, onEvents: noteEvents(petId) }),
    );
    if (sess !== null) showSession(sess, sample);
  };

  /**
   * 其他分頁改過存檔時載入最新進度（只在佇列內呼叫）。回傳 false 表示 session 已停用，呼叫端不得再結算。
   * 同一隻貓被舊網頁寫回 v1 或內容損毀時保留本頁進度，由下一次存檔恢復。
   */
  const pullExternal = async (sess: GameSession): Promise<boolean> => {
    if (external === undefined) return true;
    let text: string | null;
    try {
      text = await deps.kv.getItem(ADOPTED_STORAGE_KEY);
    } catch (e) {
      log(`讀取其他分頁的存檔失敗，沿用本頁進度（${errorText(e)}）`);
      return true;
    }
    if (text === knownText || (text === null && knownText === undefined)) return true;
    const seen = inspectAdoptedSave(text, log);
    if (seen.kind === 'future') {
      sessions.lockForFutureSave();
      setLocked(true);
      return false;
    }
    const kittenId = sess.getEngine().getState().pet.id;
    if (seen.kind === 'none' || ('adopted' in seen && seen.adopted.kitten.kitten.kittenId !== kittenId)) {
      await lifecycle.release();
      external.onReplaced();
      return false;
    }
    if (seen.kind === 'ok') await sess.replaceFromSave(seen.gameState);
    knownText = text ?? undefined;
    return true;
  };

  const headTaps = createDoubleTap();
  /** 首頁自己播放的互動，以 Game Core 的開始時間辨認；其餘玩家互動照決策顯示。 */
  let playedAt: number | null = null;
  let touched: GameSession | null = null;
  /** 摸、戳、玩耍結算後：這次的動作是否由決策播放（翻肚、不理人、醒來、還沒輪到或早就在播的互動）。 */
  const playsByDecision = (sess: GameSession, startedBefore: number | null): boolean => {
    const { activeCategory, activeVariant, activeStartedAt } = sess.getEngine().getBehaviorState();
    if (activeCategory === 'SLEEP_MODE') return true;
    if (activeCategory !== 'PLAYER_INTERACTION') return false;
    const byHome = activeVariant !== 'PET_DOUBLE_TAP' && activeVariant !== 'PET_IGNORED' && (activeStartedAt !== startedBefore || activeStartedAt === playedAt);
    playedAt = byHome ? activeStartedAt : null;
    return !byHome;
  };

  /** 同一種互動已結算，正等貓醒來或吃喝完才播。前面的動作時間已過、只是還沒重新詢問時不算。 */
  const isQueued = (sess: GameSession, kind: 'pet' | 'play', now: number): boolean => {
    const { activeEndsAt, queuedInteractions } = sess.getEngine().getBehaviorState();
    const type = kind === 'pet' ? 'PetCat' : 'PlayWithPet';
    return activeEndsAt !== null && now < activeEndsAt && queuedInteractions?.some((s) => s.type === type) === true;
  };

  /** 被惹生氣的動作還沒結束。 */
  const isAngry = (sess: GameSession, now: number): boolean => {
    const { activeCategory, activeEndsAt } = sess.getEngine().getBehaviorState();
    return activeCategory === 'NEGATIVE_REACTION' && activeEndsAt !== null && now < activeEndsAt;
  };

  const interact = (kind: InteractKind, headTap?: HeadTap, once = false): Promise<InteractOutcome> => {
    const tapped = headTap === undefined ? null : deps.sampleClock().then((s) => s.wallMs, () => null);
    return runSerial(async (): Promise<InteractOutcome> => {
      const sess = sessions.getSession();
      if (sess === null || !(await pullExternal(sess))) return { ok: false, message: futureLocked ? FUTURE_SAVE_NOTICE : SAVE_FAILED_MESSAGE };
      if (sess !== touched) {
        touched = sess;
        playedAt = null;
        headTaps.reset();
      }
      const animated = kind === 'pet' || kind === 'poke' || kind === 'play';
      const tapAt = await tapped;
      const second = tapAt !== null && headTaps.isSecond(tapAt);
      if (headTap === 'busy' && !second) return { ok: true, hiss: false, shown: true };
      let sample: SaveClockSample;
      try {
        sample = await deps.sampleClock();
      } catch (e) {
        return { ok: false, message: `無法取得裝置時鐘：${errorText(e)}` };
      }
      if (sessions.getSession() !== sess) return { ok: false, message: '' }; // 取樣途中已重置或換貓，不是存檔失敗
      if (once && !second && (kind === 'pet' || kind === 'play') && isQueued(sess, kind, sample.wallMs)) return { ok: true, hiss: false, shown: true };
      enterForeground(sess, sample);
      const before = sess.getEngine().getBehaviorState();
      const cat = catBefore(sess);
      const r = await sess.applyInteraction(kind, sample, second ? 'double_tap' : undefined, homeCaps());
      if (tapAt !== null) headTaps.note(tapAt, r.ok && r.outcome?.status === 'executed');
      else if (animated) headTaps.reset();
      const outcome = outcomeFromSession(r);
      if (sessions.getSession() !== sess) return outcome; // 結算途中已重置或換貓，不顯示舊數值
      showNeeds(r.needsAndCoins);
      showCare(sess, sample);
      syncCritical();
      noteHabit(sess);
      const shown = animated && outcome.ok && playsByDecision(sess, before.activeCategory === 'PLAYER_INTERACTION' ? before.activeStartedAt : null);
      if (!animated || shown) idlePlayer?.pollNow(); // 放碗後貓可能立刻去吃；反應由決策播放
      if (!outcome.ok) return outcome;
      const cue = catCueOf(kind, cat, r);
      return { ...outcome, ...(shown && { shown }), ...(cue !== null && { cue }) };
    });
  };

  const throwToy = (location: ToyLocation = 'home'): Promise<ToyThrowOutcome> =>
    runSerial(async (): Promise<ToyThrowOutcome> => {
      const sess = sessions.getSession();
      if (sess === null || !(await pullExternal(sess))) return { ok: false, message: futureLocked ? FUTURE_SAVE_NOTICE : SAVE_FAILED_MESSAGE };
      let sample: SaveClockSample;
      try {
        sample = await deps.sampleClock();
      } catch (e) {
        return { ok: false, message: `無法取得裝置時鐘：${errorText(e)}` };
      }
      if (sessions.getSession() !== sess) return { ok: false, message: '' }; // 取樣途中已重置或換貓，不是存檔失敗
      // 已經答應、正等著玩：不再判定
      if (location === 'home' && isQueued(sess, 'play', sample.wallMs)) return { ok: true, joined: true, situation: 'awake', hiss: false };
      // 在外面正生氣：不理玩具，不判定要不要回家（PO 2026-12-31）
      if (location === 'away' && isAngry(sess, sample.wallMs)) return { ok: true, joined: false, situation: 'away', hiss: true };
      if (location === 'home') enterForeground(sess, sample);
      const r = await sess.throwToy(sample, location, location === 'home' ? homeCaps() : undefined);
      const base = outcomeFromSession(r);
      const outcome: ToyThrowOutcome = r.ok ? { ok: true, joined: r.joined, situation: r.situation, hiss: base.ok && base.hiss, ...(r.stay !== undefined && { stay: r.stay }) } : { ok: false, message: r.message };
      if (sessions.getSession() !== sess) return outcome; // 結算途中已重置或換貓，不顯示舊數值
      showNeeds(r.needsAndCoins);
      showCare(sess, sample);
      syncCritical();
      noteHabit(sess);
      idlePlayer?.pollNow(); // 醒來、站著等或生氣由決策播放
      return outcome;
    });

  /** 補算到現在（D-263-36、38；不設上限、不限制時間調快）；`write` 為 false 時只更新記憶體。 */
  const catchUp = (write: boolean): Promise<void> =>
    runSerial(async () => {
      const sess = sessions.getSession();
      if (sess === null || !(await pullExternal(sess))) return;
      let sample: SaveClockSample;
      try {
        sample = await deps.sampleClock();
      } catch {
        return;
      }
      if (sessions.getSession() !== sess) return; // 取樣途中已重置或換貓
      enterForeground(sess, sample);
      const r = await (write ? sess.advanceToForeground(sample, homeCaps()) : sess.advanceInMemory(sample, homeCaps()));
      if (sessions.getSession() !== sess) return;
      showNeeds(r.needsAndCoins);
      showCare(sess, sample);
      syncCritical();
      noteHabit(sess);
      if (!r.ok) deps.onNotice(r.message);
      else if (r.saveFailed) deps.onNotice(SAVE_FAILED_MESSAGE);
    }).catch((e: unknown) => log(`補算失敗：${errorText(e)}`));

  /** 首頁上不寫存檔的小事件；完成後立即詢問下一個動作。[stillFor]：排隊期間貓已改做別的事就不送。 */
  const tellHome = (what: string, job: (sess: GameSession, sample: SaveClockSample) => Promise<SessionActionResult>, stillFor?: number | null): Promise<void> => {
    const owner = sessions.getSession();
    return runSerial(async () => {
      const sample = await deps.sampleClock();
      const sess = sessions.getSession();
      if (sess === null || sess !== owner || idlePlayer === null) return;
      if (stillFor !== undefined && sess.getEngine().getBehaviorState().activeStartedAt !== stillFor) return;
      enterForeground(sess, sample);
      const r = await job(sess, sample);
      if (!r.ok || sessions.getSession() !== sess) return;
      showNeeds(keepShownNeeds(shown, r.needsAndCoins));
      showCare(sess, sample);
      syncCritical();
      noteHabit(sess);
      idlePlayer?.pollNow();
    }).catch((e: unknown) => log(`${what}失敗：${errorText(e)}`));
  };

  /** 目前開著的正是這隻貓、且存檔可寫時才回傳 session（避免寫進別隻貓）。 */
  const sessionOf = async (kittenId: string): Promise<GameSession | null> => {
    const sess = sessions.getSession();
    if (sess === null || !(await pullExternal(sess))) return null;
    return sess.getEngine().getState().pet.id === kittenId ? sess : null;
  };
  const judgeOuting = (kittenId: string, judge: (sess: GameSession, sample: SaveClockSample) => Promise<boolean>): Promise<boolean> =>
    runSerial(async () => {
      const sess = await sessionOf(kittenId);
      const sample = await deps.sampleClock();
      if (sess === null || deps.appState.currentState !== 'background') return false;
      const go = await judge(sess, sample);
      if (sessions.getSession() !== sess) return false; // 判定途中已重置或換貓
      showSession(sess, sample);
      return go;
    }).catch((e: unknown) => {
      log(`出門判定失敗：${errorText(e)}`);
      return false;
    });
  const recordHomeReturn = async (kittenId: string, how: HomeReturnReason): Promise<HomeStay | null> => {
    try {
      const sample = await deps.sampleClock();
      return await runSerial(async () => {
        const sess = await sessionOf(kittenId);
        if (sess === null) return null;
        outing = false;
        return sess.recordHomeReturn(sample, how);
      });
    } catch (e) {
      log(`記錄回家失敗：${errorText(e)}`);
      return null;
    }
  };

  const onExternalChange = (): void => {
    if (openKittenId !== null) {
      void catchUp(false);
      return;
    }
    // 本頁還在領養流程、另一頁已經領養：重新載入，避免之後蓋掉那隻貓。
    void deps.kv.getItem(ADOPTED_STORAGE_KEY).then(
      (text) => {
        if (openKittenId === null && text !== null) external?.onReplaced();
      },
      (e: unknown) => log(`讀取其他分頁的存檔失敗（${errorText(e)}）`),
    );
  };

  let previousCore = 0;
  let jumpsDone = 0;
  let wasReduced: boolean | null = null;
  const pollPose = (): Promise<PolledPose | null> =>
    runSerial(async () => {
      const sess = sessions.getSession();
      if (sess === null) return null;
      const walks = litterWalks;
      const epoch = walks?.epoch() ?? 0;
      const sample = await deps.sampleClock();
      const reduced = deps.reducedMotion?.() ?? false;
      const caps = homeCaps() ?? NO_AFFORDANCES;
      enterForeground(sess, sample);
      let r = await sess.advanceInMemory(sample, caps);
      const events = r.ok ? [...r.result.events] : [];
      const putDown = putDownIn === sess;
      if (r.ok && (putDown || (sess.getEngine().getLastDecision().locomotion === 'jump' && (jumpDone || !caps.canJump)))) {
        r = await sess.finishJump(sample, caps, putDown);
        if (r.ok) {
          jumpsDone++;
          events.push(...r.result.events);
        }
        if (r.ok && putDown) putDownIn = null;
      }
      if (!r.ok || sessions.getSession() !== sess) return null;
      walks?.polled(epoch, sess, sample.wallMs, events, sess.getEngine().getViewModel().litterBox?.overdue === true);
      jumpDone = false;
      showNeeds(keepShownNeeds(shown, r.needsAndCoins));
      showCare(sess, sample);
      syncCritical();
      noteHabit(sess);
      const now = Math.max(sample.wallMs, sess.getEngine().getState().pet.lastSimulatedAt);
      const seen = readSnapshot(sess, now);
      const actual = seen.display.isHealthCritical;
      const snapshot = { ...seen, display: { ...seen.display, isHealthCritical: deps.displayCritical?.(actual) ?? actual } };
      const { activeCategory, activeStartedAt } = sess.getEngine().getBehaviorState();
      if (reduced && wasReduced === false) walks?.halt();
      wasReduced = reduced;
      const { pose, nextAt } = resolveHomePose(snapshot, activeCategory, now, previousCore, caps, jumpsDone, activeStartedAt === playedAt);
      previousCore = pose.rive.coreAnimIndex;
      return { pose, nextAt, now };
    });

  return {
    interact,
    needsBowlConfirm: (bowl, action) => bowlActionNeedsConfirm(care, bowl, action),
    litterBox: () => care?.litterBox ?? null,
    throwToy,
    playIdle: (onPose, litter) => {
      const walks = litter === undefined ? null : createLitterWalks({ ...litter, visit: () => deps.reducedMotion?.() !== true && litter.visit() });
      litterWalks = walks;
      const player = createDecisionPlayer({
        poll: pollPose,
        onPose: (pose) => {
          onPose(pose);
          walks?.play();
        },
        setTimer: deps.setTimer,
        clearTimer: deps.clearTimer,
        onError: (e) => log(`詢問動作失敗：${errorText(e)}`),
      });
      idlePlayer = player;
      outing = false;
      if (deps.appState.currentState !== 'background') player.start();
      const sub = deps.appState.addEventListener('change', (state) => {
        if (state === 'background') {
          player.stop();
          walks?.reset();
        } else player.start();
      });
      return () => {
        if (idlePlayer === player) idlePlayer = null;
        player.stop();
        if (litterWalks === walks) litterWalks = null;
        walks?.reset();
        sub.remove();
      };
    },
    finishJump: (afterDrag = false) => {
      jumpDone = true;
      if (afterDrag) putDownIn = sessions.getSession();
      idlePlayer?.pollNow();
    },
    reachDestination: (reached) =>
      tellHome('回報走到', (sess, sample) => sess.reachDestination(sample, reached, homeCaps()), sessions.getSession()?.getEngine().getBehaviorState().activeStartedAt ?? null),
    tapFloor: () => tellHome('點地板', (sess, sample) => sess.tapFloor(sample, homeCaps())),
    favoriteSpot: () => {
      const sess = sessions.getSession();
      if (sess === null) return null;
      const { pet } = sess.getEngine().getState();
      return favoriteSpotOf(pet, pet.lastSimulatedAt, sess.getTimezoneOffsetMinutes());
    },
    refreshPose: () => idlePlayer?.pollNow(),
    resume: () => catchUp(true),
    checkOuting: (kittenId, overlayPermitted) => judgeOuting(kittenId, (sess, sample) => sess.checkOuting(sample, overlayPermitted)),
    canGoOutAgain: (kittenId, overlayPermitted) => judgeOuting(kittenId, (sess, sample) => sess.canGoOutAgain(sample, overlayPermitted)),
    beginOuting: async () => {
      outing = true;
      leaveForeground();
      await sessions.getSession()?.beginOuting();
    },
    recordHomeReturn,
    recordWentOut: (kittenId, byItself) =>
      runSerial(async () => {
        const sess = await sessionOf(kittenId);
        if (sess === null) return;
        await deps.diary?.recordWentOut(kittenId);
        if (byItself) await sess.recordWentOut(await deps.sampleClock());
      }).catch((e: unknown) => log(`記錄出門失敗：${errorText(e)}`)),
    syncCritical,
    resyncCritical: () => {
      pusher.reset();
      syncCritical();
    },
    release: () => lifecycle.release(),
    forget: async () => {
      await lifecycle.release();
      await deps.diary?.clear();
    },

    start: () => {
      let disposed = false;
      const foreground = deps.appState.addEventListener('change', (state) => {
        if (state === 'background') leaveForeground();
        if (state !== 'active') return;
        if (idlePlayer !== null) outing = false; // 首頁還開著：放養沒有成功開始
        void catchUp(true);
      });
      const tick = createTickRunner({
        enqueue: runSerial,
        sample: deps.sampleClock,
        advanceInMemory: async (sample: SaveClockSample) => {
          const sess = sessions.getSession();
          if (sess === null) return null;
          enterForeground(sess, sample);
          const result = await sess.advanceInMemory(sample, homeCaps());
          if (sessions.getSession() !== sess) return null;
          // 放養時沒有姿勢輪詢，跨日後的「今天」進度由這裡更新。
          if (!disposed) showCare(sess, sample);
          noteHabit(sess);
          if (result.ok) litterWalks?.ticked(sess, sample.wallMs, result.result.events);
          return result;
        },
        onResult: (r) => {
          if (r === null) return;
          showNeeds(r.needsAndCoins);
          syncCritical();
        },
        isDisposed: () => disposed,
        onError: (e) => log(`前景推進失敗：${errorText(e)}`),
      });
      const ticker = createForegroundTicker({
        appState: deps.appState,
        setInterval: deps.setInterval,
        clearInterval: deps.clearInterval,
        onTick: () => {
          void tick();
        },
      });
      // 懸浮窗橋接結算後更新需求列與危急旗標（叫回家後首頁數值即為最新）。
      const unsubscribe = sessions.subscribe((sess) => {
        showNeeds(keepShownNeeds(shown, sess.getNeedsAndCoins()));
        syncCritical();
      });
      const unsubscribeExternal = external?.subscribe(onExternalChange);
      return () => {
        disposed = true;
        foreground.remove();
        ticker.dispose();
        unsubscribe();
        unsubscribeExternal?.();
      };
    },

    openAdopted: ({ adopted, bootSave, sample }) => {
      const adoptedId = adopted.kitten.kitten.kittenId;
      let cancelled = false;
      openKittenId = adoptedId;
      const held = sessions.getSession();
      const plan = planSessionAttach({ bootSave, heldPetId: held?.getEngine().getState().pet.id ?? null, adoptedId });
      if (plan === 'future') {
        sessions.lockForFutureSave();
        setLocked(true);
      } else if (plan === 'reuse' && held !== null) {
        showSession(held, sample);
      } else if (plan === 'boot' && bootSave?.kind === 'ok') {
        knownText = '';
        attach(bootSave.gameState, sample, bootSave.adopted.kitten);
        if (bootSave.saveFailed) deps.onNotice(SAVE_FAILED_MESSAGE);
        // 冷啟動先顯示存檔數值，再立即補算離開期間的變化。
        void catchUp(true);
      } else {
        // 換貓：先停用舊 session 並等其寫入結束，才寫入新貓的存檔。
        const released = lifecycle.release();
        const alive = lifecycle.token();
        knownText = undefined;
        void (async () => {
          await released;
          let now = sample;
          try {
            now = await deps.sampleClock();
          } catch {
            // 取不到新樣本時沿用最近一次（領養當下已取樣）
          }
          if (cancelled || !alive()) return;
          const built = buildAdoptedGameState(deps.config, adopted, now, log);
          if (!built.ok) {
            log(`領養後建立 GameState 失敗（${built.reason}）`);
            deps.onNotice(SAVE_FAILED_MESSAGE);
            return;
          }
          let saveFailed = false;
          try {
            await lifecycle.write(() => kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: adopted.name, kitten: adopted.kitten, gameState: built.state })));
          } catch (e) {
            log(`領養存檔寫入失敗（${errorText(e)}）；以記憶體狀態繼續`);
            saveFailed = true;
          }
          if (cancelled || !alive()) return;
          attach(built.state, now, adopted.kitten);
          if (saveFailed) deps.onNotice(SAVE_FAILED_MESSAGE);
        })();
      }
      return () => {
        cancelled = true;
        openKittenId = null;
        setLocked(false);
        showNeeds(null);
        showCare(null, sample);
      };
    },

    capture: (adopted, sample) => {
      const held = sessions.getSession();
      const locked = sessions.isFutureLocked();
      return () => {
        if (locked) sessions.lockForFutureSave();
        else if (held !== null && adopted !== null) attach(held.getEngine().getState(), sample, adopted.kitten);
      };
    },
  };
}
