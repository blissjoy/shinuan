/**
 * 網頁版生命動畫計時器（PR-C／#262）。獨立於 RiveStage.tsx，僅用結構型別、自 globalThis 取 document／matchMedia，
 * 不依賴 DOM／vite 型別，可由 tests 專案直接型別檢查與單元測試。
 */

/** 生命動畫計時器間隔（比照 Android CatStage：一般 50ms、reduced 250ms）。 */
export const LIFE_MOTION_INTERVAL_MS = 50;
export const LIFE_MOTION_REDUCED_INTERVAL_MS = 250;

export interface MotionStage {
  setMotionMode(active: boolean, reduced: boolean): void;
  tickMotion(dtMs: number): void;
}

interface VisibilityDoc {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}

interface ReducedQuery {
  readonly matches: boolean;
  addEventListener(type: 'change', fn: (event: { readonly matches: boolean }) => void): void;
  removeEventListener(type: 'change', fn: (event: { readonly matches: boolean }) => void): void;
}

interface MotionGlobals {
  readonly document: VisibilityDoc;
  readonly window?: { readonly matchMedia?: (query: string) => ReducedQuery };
}

/**
 * 啟動生命動畫：頁面可見時以計時器呼叫 tickMotion；不可見時停止。
 * 不使用隨機數（E5）；回傳的函式會清除計時器與監聽並呼叫 setMotionMode(false, reduced)。
 */
export function startLifeMotion(stage: MotionStage, onError: (message: string) => void): () => void {
  const g = globalThis as unknown as MotionGlobals;
  const doc = g.document;
  const query = typeof g.window?.matchMedia === 'function' ? g.window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = query?.matches ?? false;
  let running: boolean | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const apply = (force: boolean): void => {
    if (stopped) return;
    const active = doc.visibilityState === 'visible';
    if (!force && running === active) return;
    running = active;
    clearInterval(timer);
    timer = undefined;
    stage.setMotionMode(active, reduced);
    if (!active) return;
    let previous = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      try {
        stage.tickMotion(now - previous);
        previous = now;
      } catch (error) {
        clearInterval(timer);
        timer = undefined;
        onError('LifeMotion VM: ' + (error instanceof Error ? error.message : String(error)));
      }
    }, reduced ? LIFE_MOTION_REDUCED_INTERVAL_MS : LIFE_MOTION_INTERVAL_MS);
  };
  const onVisibility = (): void => apply(false);
  const onReducedChange = (event: { readonly matches: boolean }): void => {
    reduced = event.matches;
    apply(true);
  };
  doc.addEventListener('visibilitychange', onVisibility);
  query?.addEventListener('change', onReducedChange);
  apply(true);
  return () => {
    if (stopped) return;
    stopped = true;
    doc.removeEventListener('visibilitychange', onVisibility);
    query?.removeEventListener('change', onReducedChange);
    clearInterval(timer);
    stage.setMotionMode(false, reduced);
  };
}
