/**
 * 貓家的體型等級換圖。不依賴 React 與原生模組，由 `useStageSlots` 與 `StageBox` 驅動。
 *
 * Android 的 Rive 不能就地換圖，只能重新掛載，掛載後會播開場標誌；標誌不得遮蓋、縮短或移除。
 * 因此貓在家時只在背景做好新圖備用，等舞台本來就會重新掛載時才換上。
 */
import type { BodyLevel } from '../compose/compose-service';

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
  /** 舞台下次掛載會用的等級：有備用圖時為備用圖的等級。 */
  readonly nextLevel: BodyLevel;
}

export interface LevelSwapDeps<S extends SlotLike> {
  /** 製作一個等級的圖；`cancel` 之後的結果不會被採用。 */
  load(level: BodyLevel): { readonly slots: Promise<S[]>; cancel(): void };
  isCancelled(error: unknown): boolean;
  onChange(state: LevelSwapState<S>): void;
  warn(message: string): void;
}

export interface LevelSwap {
  setLevel(level: BodyLevel): void;
  /** 貓在桌面時舞台不掛載，可以直接換圖。 */
  setAway(away: boolean): void;
  dispose(): void;
}

interface Images<S> {
  readonly slots: S[];
  readonly level: BodyLevel;
  release(): void;
}

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 建立後立即製作 `initial` 等級的圖；還沒有圖可沿用就失敗時，改做 `fallback`（上次成功的等級）。 */
export function createLevelSwap<S extends SlotLike>(initial: BodyLevel, deps: LevelSwapDeps<S>, fallback?: BodyLevel): LevelSwap {
  let wanted = initial;
  let shown: Images<S> | null = null;
  /** 做好、等舞台下次掛載才換上的圖。 */
  let pending: Images<S> | null = null;
  let loading: { readonly level: BodyLevel; cancel(): void } | null = null;
  let failed: BodyLevel | null = null;
  let error: string | null = null;
  let away = false;
  let disposed = false;

  const emit = (): void => {
    if (disposed) return;
    const level = shown?.level ?? wanted;
    deps.onChange({ slots: shown?.slots ?? null, error, level, nextLevel: pending?.level ?? level });
  };
  const hold = (slots: S[], level: BodyLevel): Images<S> => {
    const files = slots[0]?.fileSet;
    files?.retain();
    return { slots, level, release: () => void files?.release() };
  };
  const dropWork = (): void => {
    loading?.cancel();
    loading = null;
    const unused = pending;
    pending = null;
    if (unused) emit();
    unused?.release();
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
        loading = null;
        pending = hold(slots, level);
        if (shown && !away) emit();
        else adopt(pending);
      })
      .catch((e: unknown) => {
        if (loading !== mine) return;
        loading = null;
        if (deps.isCancelled(e)) return;
        if (level === wanted) failed = level;
        if (!shown && fallback !== undefined && level !== fallback) {
          deps.warn(`體型等級 ${level} 的圖無法備妥，改用上次的等級 ${fallback}：${msg(e)}`);
          load(fallback);
          return;
        }
        if (shown) deps.warn(`體型等級 ${level} 的圖無法備妥，沿用目前的圖：${msg(e)}`);
        else error = `合成失敗：${msg(e)}`;
        emit();
      });
  };

  const adopt = (next: Images<S>): void => {
    const old = shown;
    pending = null;
    shown = next;
    error = null;
    emit();
    old?.release();
  };

  /** 備妥最後要的等級；舞台沒掛載時直接換上。 */
  const evaluate = (): void => {
    if (disposed) return;
    if (shown?.level === wanted) dropWork();
    else if (pending?.level === wanted) {
      if (away) adopt(pending);
    } else if (failed !== wanted) load(wanted);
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
      // 舞台卸載：先前失敗的等級趁下次掛載前再試一次。
      if (away) failed = null;
      evaluate();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dropWork();
      shown?.release();
      shown = null;
    },
  };
}
