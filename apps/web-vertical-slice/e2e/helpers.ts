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
 * Q3 規則③：唯一放行之 console 警告（`@rive-app/webgl2@2.52.0` 實測原文，精確比對）。
 * 由 `@shinuan/cat-rive-web` 建立實例時讀取 State Machine Inputs 觸發。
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

  /** 除放行之 Rive 棄用警告外之全部 warning／error（指定階段）。 */
  violations(phase = 'app'): ConsoleRecord[] {
    return this.records.filter((r) => r.phase === phase && !(r.type === 'warning' && r.text === ALLOWED_RIVE_DEPRECATION_WARNING));
  }

  /** 斷言 Q3 規則③（指定階段）：只放行 Rive 棄用警告，其餘任何 warning／error、HTTP 錯誤皆失敗。 */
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
}

export function vs<T>(page: Page, fn: (api: VsApi) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__vs)`) as Promise<T>;
}

export async function openParents(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('screen-select-parents')).toBeVisible();
}

export async function pickPairAndConfirm(page: Page): Promise<void> {
  await page.getByTestId(`parent-card-${FATHER}`).click();
  await page.getByTestId(`parent-card-${MOTHER}`).click();
  await page.getByTestId('btn-next').click();
  await expect(page.getByTestId('screen-confirm-pairing')).toBeVisible();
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
