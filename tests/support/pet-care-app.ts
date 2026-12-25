/**
 * #129 第 1 層用的「沒有畫面的 App」：以真實的領養流程與手機、網頁共用的養貓流程（`createPetCareHost`）組成，
 * 只替換時鐘、儲存與 App 前景事件。每個實例代表一次 App 執行期；同一份 `store` 重開即為重新啟動。
 */
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/defaults-preset-parents';
import {
  createInitialFlowState,
  createLiveDataSource,
  dispatchFlowAction,
  type AdoptedPet,
  type FlowAction,
} from '../../packages/adoption-flow/src/index';
import {
  ADOPTED_STORAGE_KEY,
  createPetCareHost,
  createSessionHost,
  createSessionLifecycle,
  inspectAdoptedSave,
  loadAdoptedSave,
  type AdoptedGameState,
  type AsyncKeyValueStorage,
  type HomeCareView,
  type InteractOutcome,
  type InteractionKind,
  type NeedsAndCoins,
} from '../../packages/pet-session/src/index';

export const CONFIG = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

export interface AppClock {
  wallMs: number;
  timezoneOffsetMinutes: number;
}

/** 走完領養：選父母 → 確認配對 → 看小貓 → 選定 → 命名；`pick` 決定要第幾隻，全不選時回 null。 */
export function adoptThroughFlow(
  clock: AppClock,
  litterSeed: string,
  name: string,
  pick: (kittens: readonly AdoptedPet['kitten'][]) => number,
): AdoptedPet | null {
  const source = createLiveDataSource({ config: CONFIG, collectWarnings: () => [], seedProvider: { next: () => litterSeed } });
  const sample = { ...clock, monotonic: null };
  let state = createInitialFlowState(source, { record: null, clock: sample, testToolsAllowed: false });
  const step = (action: FlowAction): void => {
    const r = dispatchFlowAction(source, state, action);
    if (!r.ok) throw new Error(`領養流程失敗：${action.type} ${r.error.code} ${r.error.message}`);
    state = r.state;
  };
  const pair = source.listParentPairs()[0]!;
  step({ type: 'SELECT_PARENTS', fatherParentId: pair.fatherParentId, motherParentId: pair.motherParentId });
  step({ type: 'CONFIRM_PAIRING', litterSeed, clock: sample });
  const kittens = state.litter!.kittens;
  const index = pick(kittens);
  if (index < 0) return null;
  step({ type: 'VIEW_KITTEN', kittenId: kittens[index]!.kitten.kittenId });
  step({ type: 'CHOOSE_KITTEN' });
  step({ type: 'CONFIRM_NAME', name });
  return state.adopted;
}

export interface PetApp {
  readonly notices: readonly string[];
  readonly logs: readonly string[];
  state(): AdoptedGameState;
  /** 畫面目前顯示的數值與照顧內容。 */
  shown(): { readonly needs: NeedsAndCoins | null; readonly care: HomeCareView | null };
  interact(kind: InteractionKind): Promise<InteractOutcome>;
  /** 回到前景：補算到現在並存檔。 */
  resume(): Promise<void>;
  /** App 開著時的每分鐘推進。 */
  tick(): Promise<void>;
  failNextSave(): void;
  /** 程序被關掉：之後的寫入都不會進到儲存。 */
  kill(): void;
  leave(): void;
}

export const savedState = (store: ReadonlyMap<string, string>): AdoptedGameState => {
  const seen = inspectAdoptedSave(store.get(ADOPTED_STORAGE_KEY) ?? null);
  if (seen.kind !== 'ok') throw new Error(`存檔無法讀回：${seen.kind}`);
  return seen.gameState;
};

/** 開啟 App 進入首頁；`adopted` 只在剛領養時傳入，其餘由存檔載入。 */
export async function openPetApp(store: Map<string, string>, clock: AppClock, adopted: AdoptedPet | null = null): Promise<PetApp> {
  const notices: string[] = [];
  const logs: string[] = [];
  let alive = true;
  let failSave = false;
  let needs: NeedsAndCoins | null = null;
  let care: HomeCareView | null = null;
  let onTick: () => void = () => undefined;
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      if (failSave) {
        failSave = false;
        throw new Error('injected save failure');
      }
      if (alive) store.set(k, v);
    },
    removeItem: async (k) => void store.delete(k),
  };
  const sessions = createSessionHost();
  const sample = () => ({ wallMs: clock.wallMs, timezoneOffsetMinutes: clock.timezoneOffsetMinutes });
  const host = createPetCareHost({
    config: CONFIG,
    kv,
    sampleClock: async () => sample(),
    sessions,
    lifecycle: createSessionLifecycle(sessions),
    appState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    setInterval: (fn) => {
      onTick = fn;
      return 0;
    },
    clearInterval: () => undefined,
    setTimer: () => 0,
    clearTimer: () => undefined,
    onNeeds: (n) => (needs = n),
    onCare: (c) => (care = c),
    pushCritical: async () => true,
    onNotice: (t) => notices.push(t),
    onFutureLocked: (locked) => {
      if (locked) notices.push('存檔版本較新');
    },
    log: (m) => logs.push(m),
  });
  const stop = host.start();
  const bootSave = adopted === null ? await loadAdoptedSave(kv, CONFIG, sample(), (m) => logs.push(m)) : null;
  if (bootSave !== null && (bootSave.kind !== 'ok' || bootSave.migrated)) throw new Error(`重開時存檔未能直接載入：${bootSave.kind}`);
  const cat = adopted ?? (bootSave?.kind === 'ok' ? bootSave.adopted : null);
  if (cat === null) throw new Error('沒有可開啟的貓');
  const close = host.openAdopted({ adopted: cat, bootSave, sample: sample() });
  for (let i = 0; sessions.getSession() === null; i += 1) {
    if (i > 1000) throw new Error('首頁沒有就緒');
    await new Promise<void>((r) => setImmediate(r));
  }
  await host.resume();
  return {
    notices,
    logs,
    state: () => sessions.getSession()!.getEngine().getState(),
    shown: () => ({ needs, care }),
    interact: (kind) => host.interact(kind),
    resume: () => host.resume(),
    tick: async () => {
      onTick();
      // 推進只用 Promise 排隊，等一輪事件迴圈即已完成。
      await new Promise<void>((r) => setImmediate(r));
    },
    failNextSave: () => (failSave = true),
    kill: () => (alive = false),
    leave: () => {
      close();
      stop();
    },
  };
}
