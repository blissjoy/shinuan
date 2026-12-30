import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { expect, type BrowserContext, type ConsoleMessage, type Page } from '@playwright/test';

export const REPO_ROOT = resolve(import.meta.dirname, '..', '..', '..');
/** 證據輸出（已被 .gitignore 忽略之 test-results/_tmp/；可用 VS_EVIDENCE_DIR 覆寫）。 */
export const EVIDENCE_DIR = process.env['VS_EVIDENCE_DIR'] ?? join(REPO_ROOT, 'test-results', '_tmp', 'web-vertical-slice', 'evidence');

export function evidencePath(...parts: string[]): string {
  const p = join(EVIDENCE_DIR, ...parts);
  mkdirSync(dirname(p), { recursive: true });
  return p;
}

export function writeEvidence(rel: string, data: unknown): void {
  writeFileSync(evidencePath(rel), JSON.stringify(data, null, 2), 'utf8');
}

export const FATHER = 'sys-exotic-m-cream-tabby';
export const MOTHER = 'sys-exotic-f-tortoiseshell';

export interface FixtureKitten {
  kittenId: string;
  kittenIndex: number;
  hasHiddenQuirks: boolean;
  geneticsSummaryTags: string[];
  genetics: { gender: string; coatLength: string; appearance: { coatPattern: string } };
}
export interface FixtureEntry {
  seed: string;
  pairingPreview: Record<string, number | boolean>;
  litter: { litterSeed: string; litterSize: number; kittens: FixtureKitten[] };
  kittenWarnings: Array<{ kittenId: string; warnings: Array<{ code: string; field: string; requested: unknown; fallback: string; message: string }> }>;
}
export const FIXTURE = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'adoption-flow', 'fixtures', 'fixture-core.v1.json'), 'utf8')) as { entries: FixtureEntry[] };

export function fixtureEntry(seed: string): FixtureEntry {
  const e = FIXTURE.entries.find((x) => x.seed === seed);
  if (!e) throw new Error(`夾具無 seed ${seed}`);
  return e;
}

/**
 * Q3 規則③（ADR-004 第 2a 單後）：已遷移至 ViewModel Data Binding，Rive 棄用警告放行數為 0。
 * 本常數僅用於「計數並斷言為 0」（`@rive-app/webgl2@2.52.0` 舊 state-machine-inputs 警告原文），不再放行。
 */
export const ALLOWED_RIVE_DEPRECATION_WARNING =
  '[Rive: state-machine-inputs] State machine inputs are deprecated and will be removed in a future major version: please use data binding properties instead. See https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs for how to migrate.\nTo suppress this warning, set Rive.suppressDeprecationWarnings = ["state-machine-inputs"]';

export interface ConsoleRecord {
  readonly type: string;
  readonly text: string;
  readonly phase: string;
  /** 發生時之流程里程碑（證據用）。 */
  readonly step: string;
}

/** 收集全部 console warning／error、pageerror、失敗請求與 HTTP >= 400 回應。 */
export class ConsoleWatch {
  readonly records: ConsoleRecord[] = [];
  readonly httpErrors: string[] = [];
  phase = 'app';
  step = 'start';
  constructor(page: Page) {
    page.on('console', (m: ConsoleMessage) => {
      const t = m.type();
      if (t === 'warning' || t === 'error') this.records.push({ type: t, text: m.text(), phase: this.phase, step: this.step });
    });
    page.on('pageerror', (e) => this.records.push({ type: 'pageerror', text: e.message, phase: this.phase, step: this.step }));
    page.on('requestfailed', (r) => this.httpErrors.push(`requestfailed ${r.url()} ${r.failure()?.errorText ?? ''}`));
    page.on('response', (r) => {
      if (r.status() >= 400) this.httpErrors.push(`HTTP ${r.status()} ${r.url()}`);
    });
  }

  allowedCount(phase = 'app'): number {
    return this.records.filter((r) => r.phase === phase && r.type === 'warning' && r.text === ALLOWED_RIVE_DEPRECATION_WARNING).length;
  }

  /** 指定階段之全部 warning／error（放行數 0，含 Rive 棄用警告）。 */
  violations(phase = 'app'): ConsoleRecord[] {
    return this.records.filter((r) => r.phase === phase);
  }

  /** 斷言 Q3 規則③（指定階段）：不放行任何警告，任何 warning／error、HTTP 錯誤皆失敗。 */
  assertClean(phase = 'app'): void {
    expect(this.violations(phase), JSON.stringify(this.violations(phase), null, 1)).toEqual([]);
    expect(this.httpErrors, this.httpErrors.join('\n')).toEqual([]);
  }
}

export interface VsApi {
  getFlowState(): { step: string; litter: { litterSeed: string } | null; viewedKittenId: string | null; adopted: { name: string; homeAnimation: string } | null; dataSource: string };
  getStage(): {
    kittenId: string;
    phase: string;
    error: { phase: string; message: string } | null;
    prepareMs: number | null;
    mountMs: number | null;
    slotStatuses: Array<{ slot: string; status: string }>;
    contractOk: boolean | null;
    artboard: string | null;
    stateMachineFound: boolean | null;
    runtimeVersion: string | null;
    coreAnimIndex: number | null;
    isIdle: boolean | null;
    bodyLevel: number | null;
  } | null;
  getStageStats(): { created: number; disposed: number; failed: number; live: number };
  getComposeLog(): Array<{ kittenId: string; purpose: string; composeMs: number; snapshotOrEncodeMs: number; runtimeWarnings: unknown[]; comparison: { equal: boolean } }>;
  getPoolTimings(): { layerCount: number; fetchMs: number; decodeMs: number; poolMs: number } | null;
  getAdvanceCount(): number;
  getBootInfo(): { sessionLoad: string; corruptReason: string | null; testToolsAllowed: boolean } | null;
  getPendingLitter(): { litterSeed: string; fatherParentId: string; motherParentId: string } | null;
  getR1Record(): { testMode: boolean; activePendingLitter: { litterSeed: string } | null; dailyLimits: unknown } | null;
}

export function vs<T>(page: Page, fn: (api: VsApi) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__vs)`) as Promise<T>;
}

export async function openParents(page: Page, query = ''): Promise<void> {
  // D1～D12：已移除「開始領養」過渡頁，啟動直達「拾起你我緣分」。
  await page.goto(`/${query}`);
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

/** 貓屋：切到指定品種（已是該品種則不動）。 */
export async function catRoomSelectBreed(page: Page, breedId: string): Promise<void> {
  await expect(page.getByTestId('screen-catroom')).toBeVisible();
  if ((await page.getByTestId('catroom-breed-capsule').getAttribute('data-breed-id')) === breedId) return;
  await page.getByTestId('catroom-breed-capsule').click();
  await page.getByTestId(`catroom-breed-option-${breedId}`).click();
  await expect(page.getByTestId('catroom-breed-capsule')).toHaveAttribute('data-breed-id', breedId);
}

/** 貓屋：於當前品種翻房找到指定貓並以底部頭像選取（找不到則失敗）。 */
export async function catRoomSelectCat(page: Page, parentId: string): Promise<void> {
  const avatar = page.getByTestId(`catroom-avatar-${parentId}`);
  for (let i = 0; i < 8 && (await avatar.count()) === 0; i += 1) {
    const next = page.getByTestId('catroom-arrow-next');
    if ((await next.count()) === 0 || (await next.isDisabled())) break;
    await next.click();
  }
  await avatar.click();
  await expect(avatar).toHaveAttribute('data-selected', 'true');
}

/** 貓屋：加總 6 品種膠囊選單之候選隻數（data-count）；結束後選單收合。 */
export async function catRoomTotalCount(page: Page): Promise<number> {
  await page.getByTestId('catroom-breed-capsule').click();
  const counts = await page.locator('[data-testid^="catroom-breed-option-"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-count'))));
  await page.getByTestId('catroom-breed-capsule').click();
  return counts.reduce((a, b) => a + b, 0);
}

/** 貓屋：依序嘗試各品種當房貓，選到「不是 excludeId 且確認鈕可按」者後確認；回傳新選父母 id。 */
export async function catRoomPickOther(page: Page, excludeId: string): Promise<string> {
  await expect(page.getByTestId('screen-catroom')).toBeVisible();
  const ids = await page.locator('[data-testid^="catroom-avatar-"]').evaluateAll((els) => els.map((e) => (e.getAttribute('data-testid') ?? '').replace('catroom-avatar-', '')));
  for (const id of ids) {
    if (id === excludeId || id.startsWith('mock-')) continue;
    // 單擊房內貓開中央檢視卡；「♡ 選這隻」可按才代表是可確認的正式配對貓。
    await page.getByTestId(`catroom-cat-${id}`).click();
    if (await page.getByTestId('btn-focus-pick').isEnabled()) {
      await page.getByTestId('btn-focus-pick').click();
      return id;
    }
    await page.getByTestId('btn-focus-cancel').click();
  }
  throw new Error('貓屋當房沒有可確認的其他貓');
}

/** 貓屋：選定指定品種之指定貓（雙擊選定）並按「就選牠當…→」返回中控台。 */
async function catRoomPickParent(page: Page, breedId: string, parentId: string): Promise<void> {
  await catRoomSelectBreed(page, breedId);
  await catRoomSelectCat(page, parentId);
  await page.getByTestId(`catroom-cat-${parentId}`).dispatchEvent('dblclick');
  await page.getByTestId('catroom-confirm').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

/** 中控台：確保目前配對為 FATHER／MOTHER（預設推薦配對不同時經貓屋換貓；兩隻皆為 exotic 品種）。 */
export async function pickPairAndConfirm(page: Page): Promise<void> {
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  if ((await page.getByTestId('hub-father-card').getAttribute('data-parent-id')) !== FATHER) {
    await page.getByTestId('hub-father-card').click();
    await catRoomPickParent(page, 'exotic', FATHER);
  }
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', FATHER);
  if ((await page.getByTestId('hub-mother-card').getAttribute('data-parent-id')) !== MOTHER) {
    await page.getByTestId('hub-mother-card').click();
    await catRoomPickParent(page, 'exotic', MOTHER);
  }
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

export async function birthAndWaitCards(page: Page): Promise<void> {
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByTestId('vfx-birth-transition')).toHaveCount(0, { timeout: 10_000 });
}

/** 育兒房：單擊房內第 idx 隻貓開中央檢視卡（litter-info 只在此時出現；本地選取，不觸發 flow）。 */
export async function litterOpenCard(page: Page, idx: number): Promise<void> {
  await page.getByTestId(`litter-cat-${idx}`).click();
  await expect(page.getByTestId('litter-info')).toBeVisible();
}

/** 育兒房：關閉中央檢視卡（「取消」）。 */
export async function litterCloseCard(page: Page): Promise<void> {
  await page.getByTestId('btn-focus-cancel').click();
  await expect(page.getByTestId('litter-info')).toHaveCount(0);
}

/** 育兒房：單擊開檢視卡後按「♡ 選這隻」，直接進命名視窗（D-UP-06）。 */
export async function litterPickCat(page: Page, idx: number): Promise<void> {
  await litterOpenCard(page, idx);
  await page.getByTestId('btn-focus-pick').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
}

/** 育兒房：點選第 idx 隻貓（本地選取，不觸發 flow）。 */
export async function litterSelectCat(page: Page, idx: number): Promise<void> {
  await page.getByTestId(`litter-avatar-${idx}`).click();
  await expect(page.getByTestId(`litter-avatar-${idx}`)).toHaveAttribute('data-selected', 'true');
}

/**
 * 育兒房：按 ←（未選定→「要先離開育兒房嗎？」確認框）並點「尋找下一段緣分」（次數用完時文字為「明天繼續下一段緣分」，
 * 兩者同為 btn-leave-next），放棄這胎並回「拾起你我緣分」（以上次父母為預設）。
 */
export async function litterBackToHub(page: Page): Promise<void> {
  await page.getByTestId('litter-back').click();
  await expect(page.getByTestId('leave-abandon-dialog')).toBeVisible();
  await page.getByTestId('btn-leave-next').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

/** 育兒房：放棄這胎回中控台後，以同一對父母再按「誕生」（舊「同對爸媽再生一胎」選項已移除）。 */
export async function litterRedrawSameParents(page: Page): Promise<void> {
  await litterBackToHub(page);
  await birthAndWaitCards(page);
}

/** 等待舞台進入 ready 或 error。 */
export async function waitStageSettled(page: Page): Promise<string> {
  await page.waitForFunction(() => {
    const s = (window as unknown as { __vs: VsApi }).__vs.getStage();
    return s !== null && (s.phase === 'ready' || s.phase === 'error');
  }, null, { timeout: 120_000 });
  return (await vs(page, (api) => api.getStage()!.phase)) as string;
}

/** 開啟診斷面板（若尚未開啟）並指定固定 seed（空字串＝自動 live）。需在配對預覽步驟呼叫。 */
export async function selectSeed(page: Page, seed: string): Promise<void> {
  const diag = page.getByTestId('diag-panel');
  if ((await diag.getAttribute('open')) === null) await page.getByTestId('diag-toggle').click();
  await page.getByTestId('diag-seed-select').selectOption(seed);
}

/** live seed 格式（`live-<36 進位>-<序號>`，長度 ≤ 64）。 */
export const LIVE_SEED_PATTERN = /^live-[0-9a-z]+-\d+$/;

/** 完整 E2E 用：直接讀取 R1 紀錄文字（localStorage 原文）。 */
export const SESSION_STORAGE_KEY = 'shinuan.vslice.adoptionSession.v1';

/** 已領養存檔鍵。 */
export const ADOPTED_STORAGE_KEY = 'shinuan.vslice.adoptedCat.v1';

/** 同一瀏覽器的分頁共用時鐘：後開的分頁若重新從整點開始，會比存檔時間早而被當成時鐘回撥、忽略互動。 */
const hourOffsets = new WeakMap<BrowserContext, Map<number, number>>();

/** 讓頁面從當天指定鐘點（台北時間，與設定的瀏覽器時區相同）開始（之後照常流逝；重新整理不倒退），避免測試結果隨執行時間落在白天或深夜而不同。 */
export async function startAtHour(page: Page, hour: number): Promise<void> {
  const offsets = hourOffsets.get(page.context()) ?? new Map<number, number>();
  hourOffsets.set(page.context(), offsets);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  const shift = offsets.get(hour) ?? new Date(`${today}T${String(hour).padStart(2, '0')}:00:00+08:00`).getTime() - Date.now();
  offsets.set(hour, shift);
  await page.addInitScript((offset) => {
    const Real = Date;
    const now = (): number => Real.now() + offset;
    globalThis.Date = new Proxy(Real, {
      construct: (t, args) => (args.length === 0 ? new t(now()) : Reflect.construct(t, args)) as object,
      get: (t, key) => (key === 'now' ? now : Reflect.get(t, key)),
    });
  }, shift);
}

/** 等領養完成畫面出現並關掉：小貓準備好才會關（#404）。 */
export async function passAdoptedCard(page: Page): Promise<void> {
  await page.getByTestId('adopted-card').click();
  await expect(page.getByTestId('adopted-card')).toHaveCount(0, { timeout: 20_000 });
  // #421：第一次領養後自動出現新手引導，先跳過才能操作首頁。
  await page.getByTestId('home-guide-skip').click();
}

/** 從領養開始走到首頁並等舞台就緒。 */
export async function adoptToHome(page: Page, name = 'Mochi'): Promise<void> {
  await page.goto('/');
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await page.getByTestId('litter-cat-0').click();
  await page.getByTestId('btn-focus-pick').click();
  await page.getByTestId('name-input').fill(name);
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

/** 改寫個性與心情後重新整理，貓一定過來玩（機率 100%）。 */
export async function setPlayful(page: Page): Promise<void> {
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    Object.assign(save.gameState.pet.basePersonality, { curiosity: 100, laziness: 0 });
    save.gameState.pet.needs.mood = 100;
    localStorage.setItem(key, JSON.stringify(save));
  }, ADOPTED_STORAGE_KEY);
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

/** 存檔裡已結算的玩耍次數。貓自己玩的姿勢也用動作 7，要看這個才知道是不是玩家叫來的。 */
export const totalPlays = (page: Page): Promise<number> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).gameState.pet.memories.totalPlays as number, ADOPTED_STORAGE_KEY);

/** 拿出玩具直到貓肯玩；天性每次互動後會依歷史重算，貓可能不理，就等玩具停下再試。 */
export async function callToPlay(page: Page, press: () => Promise<void>): Promise<void> {
  const before = await totalPlays(page);
  await expect(async () => {
    await press();
    await expect.poll(async () => (await totalPlays(page)) > before && (await readVm(page))['coreAnimIndex'], { intervals: [50], timeout: 7_000 }).toBe(7);
  }).toPass({ timeout: 90_000, intervals: [0] });
}

/** 用鍵盤摸貓（不帶部位）；滑鼠點貓要點 `.stage-canvas`。 */
export async function petByKeyboard(page: Page): Promise<void> {
  await page.getByTestId('btn-home-cat').focus();
  await page.keyboard.press('Enter');
}

/** 讀回舞台 ViewModel 目前值（開發版）。 */
export function readVm(page: Page): Promise<Record<string, number | boolean | null>> {
  return page.locator('.stage-canvas').evaluate((el) =>
    (el as HTMLCanvasElement & { readVm(): Record<string, number | boolean | null> }).readVm());
}
