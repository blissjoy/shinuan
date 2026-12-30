/**
 * 貓家執行中的體型等級換圖。不依賴 React 與原生模組，由 `useStageSlots` 與 `StageBox` 驅動。
 *
 * Android 的 Rive 不能就地換圖，只能重新掛載，掛載後會先播開場標誌；同時又只允許一個 Rive 實例。
 * 因此換圖時用舊等級的靜態圖蓋住舞台：先載好靜態圖，再做新圖，做好後同一次更新蓋上並重新掛載，標誌播完才移除。
 */
import type { BodyLevel } from '../compose/compose-service';

/** 新舞台就緒後再蓋多久：開場標誌在 2.0～2.5 秒間結束（桌面瀏覽器量測），留餘裕。 */
export const SPLASH_COVER_MS = 3000;

/** 靜態圖：不掛載、載入中（看不見）、已載入（看不見）、蓋住舞台。 */
export type StageCover = 'none' | 'loading' | 'held' | 'shown';

interface FileHolder {
  retain(): unknown;
  release(): unknown;
}
/** 舞台圖；同一組圖共用一個檔案集合。 */
interface SlotLike {
  readonly fileSet?: FileHolder | undefined;
}

export interface LevelSwapState<S extends SlotLike> {
  readonly slots: S[] | null;
  readonly error: string | null;
  /** `slots` 的等級；還沒有圖時為正在製作的等級。 */
  readonly level: BodyLevel;
  readonly cover: StageCover;
}

export interface LevelSwapDeps<S extends SlotLike> {
  /** 製作一個等級的圖；`cancel` 之後的結果不會被採用。 */
  load(level: BodyLevel): { readonly slots: Promise<S[]>; cancel(): void };
  isCancelled(error: unknown): boolean;
  onChange(state: LevelSwapState<S>): void;
  warn(message: string): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface LevelSwap {
  setLevel(level: BodyLevel): void;
  /** 貓在桌面時舞台不掛載。 */
  setAway(away: boolean): void;
  /** 目前等級的靜態圖是否可用。 */
  setStill(available: boolean): void;
  coverLoaded(): void;
  coverFailed(): void;
  /** App 進背景時動畫停住，回來後重新計時。 */
  setActive(active: boolean): void;
  /** 舞台狀態；回傳 false 表示不要往外回報（換圖失敗，正在換回舊圖）。 */
  stage(status: 'idle' | 'loading' | 'ready' | 'error'): boolean;
  dispose(): void;
}

interface Images<S> {
  readonly slots: S[];
  readonly level: BodyLevel;
  release(): void;
}

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 建立後立即製作 `initial` 等級的圖。 */
export function createLevelSwap<S extends SlotLike>(initial: BodyLevel, deps: LevelSwapDeps<S>): LevelSwap {
  let wanted = initial;
  let shown: Images<S> | null = null;
  /** 做好但還不能換上的圖。 */
  let pending: Images<S> | null = null;
  let loading: { readonly level: BodyLevel; cancel(): void } | null = null;
  /** 換圖進行中；`old` 留到新舞台成功為止。 */
  let swap: { readonly old: Images<S>; mounting: boolean; ready: boolean; reverted: boolean } | null = null;
  let failed: BodyLevel | null = null;
  let error: string | null = null;
  let cover: StageCover = 'none';
  let timer: unknown = null;
  let still = false;
  let away = false;
  let active = true;
  let stageReady = false;
  let disposed = false;

  const emit = (): void => {
    if (!disposed) deps.onChange({ slots: shown?.slots ?? null, error, level: shown?.level ?? wanted, cover });
  };
  const setCover = (next: StageCover): void => {
    if (cover === next) return;
    cover = next;
    emit();
  };
  const hold = (slots: S[], level: BodyLevel): Images<S> => {
    const files = slots[0]?.fileSet;
    files?.retain();
    return { slots, level, release: () => void files?.release() };
  };
  const stopTimer = (): void => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  };
  const dropWork = (): void => {
    loading?.cancel();
    loading = null;
    pending?.release();
    pending = null;
  };

  const load = (level: BodyLevel): void => {
    if (loading?.level === level) return;
    dropWork();
    const job = deps.load(level);
    const mine = { level, cancel: job.cancel };
    loading = mine;
    job.slots
      .then((slots) => {
        if (loading !== mine) return;
        pending = hold(slots, level);
        loading = null;
        evaluate();
      })
      .catch((e: unknown) => {
        if (loading !== mine) return;
        loading = null;
        if (deps.isCancelled(e)) return;
        failed = level;
        if (shown) deps.warn(`體型等級 ${level} 的圖無法備妥，沿用目前的圖：${msg(e)}`);
        else error = `合成失敗：${msg(e)}`;
        cover = 'none';
        emit();
      });
  };

  const adopt = (next: Images<S>): void => {
    const old = shown;
    pending = null;
    shown = next;
    error = null;
    if (old && stageReady && !away) {
      swap = { old, mounting: false, ready: false, reverted: false };
      cover = 'shown';
      emit();
      return;
    }
    cover = 'none';
    emit();
    old?.release();
  };

  /** 依目前狀況走下一步；換圖中不插隊，結束後再看最後要的等級。 */
  function evaluate(): void {
    if (disposed || swap) return;
    if (shown?.level === wanted) {
      dropWork();
      setCover('none');
      return;
    }
    if (failed === wanted) return;
    if (shown && stageReady && !away) {
      if (!still) return setCover('none');
      if (cover === 'none') return setCover('loading');
      if (cover === 'loading') return;
    }
    if (pending?.level === wanted) adopt(pending);
    else load(wanted);
  }

  const finish = (): void => {
    stopTimer();
    const old = swap?.old;
    swap = null;
    setCover('none');
    if (old !== shown) old?.release();
    evaluate();
  };
  const startTimer = (): void => {
    stopTimer();
    if (swap?.ready && active) timer = deps.setTimer(finish, SPLASH_COVER_MS);
  };

  load(initial);

  return {
    setLevel(level) {
      if (level === wanted) return;
      wanted = level;
      failed = null;
      if (!shown) {
        error = null;
        emit();
      }
      evaluate();
    },
    setAway(next) {
      if (away === next) return;
      away = next;
      stageReady = false; // 舞台卸載；回家時會重新掛載
      if (swap) return finish();
      if (away) setCover('none');
      evaluate();
    },
    setStill(available) {
      still = available;
      evaluate();
    },
    coverLoaded() {
      if (cover !== 'loading') return;
      setCover('held');
      evaluate();
    },
    coverFailed() {
      if (swap || cover === 'none') return;
      still = false;
      evaluate();
    },
    setActive(next) {
      active = next;
      startTimer();
    },
    stage(status) {
      stageReady = status === 'ready';
      if (!swap) {
        evaluate();
        return true;
      }
      if (status === 'loading') swap.mounting = true;
      if (!swap.mounting) return true;
      if (status === 'ready' && !swap.ready) {
        swap.ready = true;
        startTimer();
      }
      if (status !== 'error') return true;
      if (swap.reverted || shown === null) {
        finish();
        return true;
      }
      stopTimer();
      const broken = shown;
      failed = broken.level;
      shown = swap.old;
      swap = { old: swap.old, mounting: false, ready: false, reverted: true };
      deps.warn(`體型等級 ${broken.level} 的舞台無法載入，換回原來的圖`);
      emit();
      broken.release();
      return false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      dropWork();
      if (swap && swap.old !== shown) swap.old.release();
      swap = null;
      shown?.release();
      shown = null;
    },
  };
}
