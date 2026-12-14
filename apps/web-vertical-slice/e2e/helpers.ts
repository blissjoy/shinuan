import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { expect, type ConsoleMessage, type Page } from '@playwright/test';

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
  } | null;
  getStageStats(): { created: number; disposed: number; failed: number; live: number };
  getComposeLog(): Array<{ kittenId: string; purpose: string; composeMs: number; snapshotOrEncodeMs: number; runtimeWarnings: unknown[]; comparison: { equal: boolean } }>;
  getPoolTimings(): { layerCount: number; fetchMs: number; decodeMs: number; poolMs: number } | null;
  getAdvanceCount(): number;
  getBootInfo(): { sessionLoad: string; corruptReason: string | null; testToolsAllowed: boolean } | null;
  getPendingLitter(): { litterSeed: string; fatherParentId: string; motherParentId: string } | null;
  getR1Record(): { testMode: boolean; activePendingLitter: { litterSeed: string } | null } | null;
}

export function vs<T>(page: Page, fn: (api: VsApi) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__vs)`) as Promise<T>;
}

export async function openParents(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

/** 中控台：確保目前配對為 FATHER／MOTHER（預設推薦配對不同時經挑選視窗換貓）。 */
export async function pickPairAndConfirm(page: Page): Promise<void> {
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  if ((await page.getByTestId('hub-father-card').getAttribute('data-parent-id')) !== FATHER) {
    await page.getByTestId('hub-father-card').click();
    await page.getByTestId(`parent-card-${FATHER}`).click();
  }
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', FATHER);
  if ((await page.getByTestId('hub-mother-card').getAttribute('data-parent-id')) !== MOTHER) {
    await page.getByTestId('hub-mother-card').click();
    await page.getByTestId(`parent-card-${MOTHER}`).click();
  }
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
}

export async function birthAndWaitCards(page: Page): Promise<void> {
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('screen-litter')).toBeVisible();
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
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

/** 放棄確認框：確認放棄現有待領養胎。 */
export async function confirmAbandon(page: Page): Promise<void> {
  await expect(page.getByTestId('abandon-confirm')).toBeVisible();
  await page.getByTestId('abandon-confirm-confirm').click();
}

/** live seed 格式（`live-<36 進位>-<序號>`，長度 ≤ 64）。 */
export const LIVE_SEED_PATTERN = /^live-[0-9a-z]+-\d+$/;

/** 完整 E2E 用：直接讀取 R1 紀錄文字（localStorage 原文）。 */
export const SESSION_STORAGE_KEY = 'shinuan.vslice.adoptionSession.v1';
