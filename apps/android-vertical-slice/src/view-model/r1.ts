/**
 * R1（每日 3 胎、待領養胎、測試工具）之純 TS 檢視層（#212 PR-3 段 A）。
 *
 * 全部為不碰 DOM 的純函式與小型狀態機，可在 Node 單元測試：
 * - 時區換算、live seed 產生與長度檢查；
 * - 剩餘胎數文字、R1 畫面狀態判斷（繼續上次那一胎、是否需要放棄確認）；
 * - R1 提交／序列化佇列（{@link createFlowDriver}）：存檔進行中不得再派發下一個 R1 動作（AC-19），
 *   並固定「先 `commitFlowResult`（先存檔）、再讓呼叫端 `setFlow`」的順序。
 *
 * 不含任何遺傳、胎數或領養規則：一切規則由 `@shinuan/adoption-flow` 與 Game Core 判定。
 */
import {
  commitFlowResult,
  dispatchFlowAction,
  getR1LitterStatus,
  type AdoptionDataSource,
  type AdoptionSessionStore,
  type ClockSample,
  type FlowAction,
  type FlowResult,
  type FlowState,
  type LitterSeedProvider,
  type R1LitterStatus,
} from '@shinuan/adoption-flow';

/** 放棄確認框原文（SPEC-ADOPT-01 §2.2.3；D1-Q3，不得改寫）。 */
export const ABANDON_CONFIRM_TEXT = '此胎貓咪將由其他玩家領養，確定要尋找下一段緣分嗎？';
/** 兄弟姊妹提示原文（S1-04:229；不得改寫）。 */
export const SIBLING_NOTICE_TEXT = '若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養';

/** 測試模式橫幅文字（Q21 B）。 */
export const TEST_MODE_BANNER_TEXT = '測試模式：不限胎數';

/** seed 長度上限（Game Core 契約：1～64）。 */
export const MAX_SEED_LENGTH = 64;

/** JS `getTimezoneOffset()`（UTC − 本地，分鐘）→ 契約的「本地 − UTC」分鐘數；避免 -0。 */
export function timezoneOffsetMinutesFromJs(jsOffset: number): number {
  return 0 - jsOffset;
}

/** 由 wall 毫秒與（目前時間）時區換成 `ClockSample`；Web 沒有單調時鐘，`monotonic` 恆為 `null`（Q18 A）。 */
export function buildClockSample(wallMs: number, jsTimezoneOffset: number): ClockSample {
  return { wallMs, timezoneOffsetMinutes: timezoneOffsetMinutesFromJs(jsTimezoneOffset), monotonic: null };
}

// ---------------------------------------------------------------------------
// seed
// ---------------------------------------------------------------------------

export interface LiveSeedProvider extends LitterSeedProvider {
  /** 每次派發前以本次時鐘樣本的 wallMs 更新；`next()` 內不讀時鐘。 */
  setWallMs(wallMs: number): void;
}

/** live seed：`live-${wallMs 的 36 進位}-${序號}`；同一 provider 內序號遞增，不用隨機數。 */
export function createSeedProvider(): LiveSeedProvider {
  let wallMs = 0;
  let seq = 0;
  return {
    setWallMs(value: number): void {
      wallMs = Math.max(0, Math.floor(value));
    },
    next(): string {
      seq += 1;
      return `live-${wallMs.toString(36)}-${seq}`;
    },
  };
}

/** 玩家（或診斷面板）指定的 seed：長度 0 或 > 64 回傳錯誤文字（不得派發），合格回傳 `null`。 */
export function checkSpecifiedSeed(seed: string): string | null {
  if (seed.length === 0) return 'seed 不可為空字串';
  if (seed.length > MAX_SEED_LENGTH) return `seed 長度不可超過 ${MAX_SEED_LENGTH} 個字元（目前 ${seed.length}）`;
  return null;
}

/**
 * 診斷面板可選之固定 seed（E5）：夾具 FIXTURE-CORE 之 20 組 seed（vs-core-001 至 vs-core-020）。
 * App 執行期不載入夾具（AC-18），此清單由 test/ 驗證與夾具一致。
 */
export const FIXTURE_SEED_OPTIONS: readonly string[] = Object.freeze(
  Array.from({ length: 20 }, (_unused, i) => `vs-core-${String(i + 1).padStart(3, '0')}`),
);

// ---------------------------------------------------------------------------
// 顯示判斷
// ---------------------------------------------------------------------------

/** 剩餘胎數文字；狀態不可得（`null`）時回傳 `null`，由畫面決定是否顯示（列入待 PO 裁定）。 */
export function remainingLittersText(status: R1LitterStatus | null): string | null {
  if (status === null) return null;
  if (status.testMode) return '今日胎數：不限（測試模式）';
  return `今日剩餘 ${status.remainingLitters}／${status.limit} 胎`;
}

export function isR1Enabled(flow: FlowState): boolean {
  return flow.session !== undefined;
}

export interface PendingLitterInfo {
  readonly litterSeed: string;
  readonly fatherParentId: string;
  readonly motherParentId: string;
}

/** 待領養胎（來自 R1 紀錄）；沒有則 `null`。 */
export function pendingLitterOf(flow: FlowState): PendingLitterInfo | null {
  const pending = flow.session?.record.activePendingLitter ?? null;
  if (pending === null) return null;
  return { litterSeed: pending.litterSeed, fatherParentId: pending.fatherParentId, motherParentId: pending.motherParentId };
}

/** 是否顯示「繼續上次那一胎」：有待領養胎、且目前不在一胎之後的步驟（SELECT_PARENTS／CONFIRM_PAIRING）。 */
export function canResumePendingLitter(flow: FlowState): boolean {
  return pendingLitterOf(flow) !== null && (flow.step === 'SELECT_PARENTS' || flow.step === 'CONFIRM_PAIRING');
}

/** 「繼續上次那一胎」的動作序列：回到該胎父母的配對預覽，再不指定 seed 確認（重用待領養胎、不扣次數）。 */
export function resumeActions(flow: FlowState): readonly FlowAction[] {
  const pending = pendingLitterOf(flow);
  if (pending === null) return [];
  const actions: FlowAction[] = [];
  const sameParents = flow.parents?.fatherParentId === pending.fatherParentId && flow.parents?.motherParentId === pending.motherParentId;
  if (!(flow.step === 'CONFIRM_PAIRING' && sameParents)) {
    actions.push({ type: 'SELECT_PARENTS', fatherParentId: pending.fatherParentId, motherParentId: pending.motherParentId });
  }
  actions.push({ type: 'CONFIRM_PAIRING' });
  return actions;
}

/**
 * 在配對預覽按「誕生」時，是否會放棄現有待領養胎（需先出放棄確認框）：
 * 有待領養胎，且父母不同，或指定的 seed 與待領養胎不同。
 */
export function birthNeedsAbandonConfirm(flow: FlowState, specifiedSeed: string): boolean {
  const pending = pendingLitterOf(flow);
  if (pending === null || flow.parents === null) return false;
  const sameParents = flow.parents.fatherParentId === pending.fatherParentId && flow.parents.motherParentId === pending.motherParentId;
  if (!sameParents) return true;
  return specifiedSeed !== '' && specifiedSeed !== pending.litterSeed;
}

/** 配對預覽按「誕生」時使用「繼續上次那一胎」文案（同父母、未指定其他 seed）。 */
export function birthIsResume(flow: FlowState, specifiedSeed: string): boolean {
  return pendingLitterOf(flow) !== null && !birthNeedsAbandonConfirm(flow, specifiedSeed);
}

/** 兄弟姊妹提示只在命名步驟、且該胎不只一隻時顯示（列入待 PO 裁定）。 */
export function showSiblingNotice(flow: FlowState): boolean {
  return flow.step === 'NAMING' && flow.litter !== null && flow.litter.kittens.length > 1;
}

/** 目前時鐘樣本下的剩餘胎數狀態（未啟用 R1 或無法換算為 `null`）。 */
export function statusOf(flow: FlowState, clock: ClockSample): R1LitterStatus | null {
  return getR1LitterStatus(flow, clock);
}

// ---------------------------------------------------------------------------
// 提交／序列化佇列
// ---------------------------------------------------------------------------

/** 需要帶時鐘樣本的動作（Game Core 以此判定每日上限、跨日、回撥）。 */
const CLOCK_ACTIONS: ReadonlySet<string> = new Set(['CONFIRM_PAIRING', 'REDRAW', 'SET_TEST_MODE', 'CLEAR_BREEDING_RECORD']);

/** 為需要時鐘的動作補上本次樣本（`clock`）；其餘原樣回傳。 */
export function withClock(action: FlowAction, clock: ClockSample): FlowAction {
  return CLOCK_ACTIONS.has(action.type) ? ({ ...action, clock } as FlowAction) : action;
}

export type DriverOutcome =
  | { readonly kind: 'busy' }
  | { readonly kind: 'seed-invalid'; readonly message: string }
  | { readonly kind: 'done'; readonly result: FlowResult };

export interface FlowDriverDeps {
  readonly source: AdoptionDataSource;
  readonly store: AdoptionSessionStore;
  readonly seedProvider: LiveSeedProvider;
  /** 每次派發取一次時鐘樣本（整批動作共用同一樣本）。 */
  readonly sampleClock: () => ClockSample;
}

export interface FlowDriver {
  /** 是否有動作（含存檔）進行中。 */
  isBusy(): boolean;
  /**
   * 依序派發動作；每個動作成功後先 `commitFlowResult`（先存檔）才進行下一個。
   * 存檔進行中再呼叫一律回 `busy`（不派發、不排隊；UI 同時停用按鈕）。任一動作失敗即停止並回傳該失敗。
   */
  submit(flow: FlowState, actions: readonly FlowAction[]): Promise<DriverOutcome>;
}

export function createFlowDriver(deps: FlowDriverDeps): FlowDriver {
  let busy = false;
  return {
    isBusy: () => busy,
    async submit(flow, actions) {
      if (busy) return { kind: 'busy' };
      busy = true;
      try {
        const clock = deps.sampleClock();
        deps.seedProvider.setWallMs(clock.wallMs);
        let current = flow;
        let last: FlowResult = { ok: true, state: flow };
        for (const action of actions) {
          if (action.type === 'CONFIRM_PAIRING' && action.litterSeed !== undefined) {
            const message = checkSpecifiedSeed(action.litterSeed);
            if (message !== null) return { kind: 'seed-invalid', message };
          }
          const dispatched = dispatchFlowAction(deps.source, current, withClock(action, clock));
          last = await commitFlowResult(dispatched, deps.store, current);
          if (!last.ok) return { kind: 'done', result: last };
          current = last.state;
        }
        return { kind: 'done', result: last };
      } finally {
        busy = false;
      }
    },
  };
}
