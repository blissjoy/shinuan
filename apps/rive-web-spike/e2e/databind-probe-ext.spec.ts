/**
 * SHINUAN-RIVE-DATABIND-MIGRATE-2A（#169）階段 1 Web 端擴充版 probe（ADR-004 §3.4）。
 *
 * 以 `@rive-app/webgl2` 載入 `databind_probe_ext.riv`（發佈含浮水印、零腳本未簽章），驗證：
 *   1 Boolean、2 Trigger、3 BlendState1DViewModel、4 notEqual／lessThan／greaterThanOrEqual、
 *   5 非零 duration 過渡、6 多 Layer 共讀同一 VM 屬性、7 referenced ImageAsset assetId 1..17 不漂移（assetLoader 之 uniqueFilename）。
 * 證據：test-results/_tmp/rive-web-spike/evidence/databind-probe-ext/（result.json＋PNG）。
 */
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { evidencePath, writeJson } from './helpers';

type Rgb = [number, number, number];
interface Px {
  blocks: Record<string, Rgb>;
  blendX: number | null;
}
interface ProbeExtApi {
  ready: Promise<Record<string, unknown> & { runtimeVersion: string; artboard: string; stateMachineNames: string[]; viewModelBound: boolean; properties: Array<{ name: string; type: string }> }>;
  set(name: 'num' | 'blend' | 'flag', v: number | boolean): number | boolean;
  read(name: 'num' | 'blend' | 'flag'): number | boolean;
  fire(): void;
  readPixels(): Px;
  sample(durationMs: number, action?: 'fire' | { name: 'num' | 'blend' | 'flag'; value: number | boolean }): Promise<Array<{ tMs: number } & Px>>;
  settle(frames?: number, extraMs?: number): Promise<void>;
  waitContent(timeoutMs?: number): Promise<number>;
  capture(): Promise<string>;
  getAssets(): Array<{ name: string; uniqueFilename: string; isImage: boolean; injected: boolean }>;
  getWarnings(): string[];
  getPageErrors(): string[];
}

const ON: Record<string, string> = { lt: 'e53935', gte: '43a047', ne: '1e88e5', bool: 'fdd835', trig: '8e24aa', dur: '00acc1' };
const OFF = 'bdbdbd';
const SLOTS = [
  'slot_head', 'slot_ear_L', 'slot_ear_R', 'slot_eye_socket_L', 'slot_eye_socket_R', 'slot_eye_iris_L', 'slot_eye_iris_R', 'slot_nose',
  'slot_body_torso', 'slot_chest_ruff', 'slot_arm_L', 'slot_arm_R', 'slot_paw_pad_L', 'slot_paw_pad_R', 'slot_leg_L', 'slot_leg_R', 'slot_tail',
];

const rgb = (hex: string): Rgb => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
function classify(c: Rgb, onHex: string, tol = 12): 'on' | 'off' | 'mid' | 'unknown' {
  const on = rgb(onHex);
  const off = rgb(OFF);
  const near = (t: Rgb) => c.every((v, i) => Math.abs(v - t[i]!) <= tol);
  if (near(on)) return 'on';
  if (near(off)) return 'off';
  return c.every((v, i) => v >= Math.min(on[i]!, off[i]!) - tol && v <= Math.max(on[i]!, off[i]!) + tol) ? 'mid' : 'unknown';
}
const state = (px: Px, name: string) => classify(px.blocks[name]!, ON[name]!);

const api = <T, A = undefined>(page: Page, fn: (p: ProbeExtApi, arg: A) => T | Promise<T>, arg?: A): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__probeExt, ${JSON.stringify(arg ?? null)})`) as Promise<T>;

test('#169 階段 1 Web：7 項擴充 probe（Boolean／Trigger／Blend1DVM／比較運算子／非零 duration／多 Layer／assetId 1..17）', async ({ page }) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  const consoleWarnings: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'warning') consoleWarnings.push(m.text());
  });

  await page.goto('/databind-probe-ext.html');
  const diag = await page.evaluate(() => (window as unknown as { __probeExt: ProbeExtApi }).__probeExt.ready);
  expect(diag.runtimeVersion).toBe('2.52.0');
  expect(diag.artboard).toBe('DatabindProbeExtRoot');
  expect(diag.stateMachineNames).toContain('ProbeExtSM');
  expect(diag.viewModelBound, 'autoBind 應綁定預設 ViewModel 實例').toBe(true);

  // 項目 7：assetLoader 收到之 17 個 referenced 影像資產 uniqueFilename 須為 <slot>-<assetId>，assetId 精確 1..17
  const assets = await api(page, (p) => p.getAssets());
  const images = assets.filter((a) => a.isImage);
  const assetRows = SLOTS.map((name, i) => {
    const want = `${name}-${i + 1}`;
    const hit = images.find((a) => a.name === name);
    return { name, assetId: i + 1, expectedUnique: want, observed: hit?.uniqueFilename ?? null, ok: !!hit && /* 允許副檔名 */ hit.uniqueFilename.replace(/\.[A-Za-z0-9]+$/, '') === want };
  });
  expect(images.length, 'referenced 影像資產數').toBe(17);
  for (const r of assetRows) expect(r.ok, `assetId 漂移：${JSON.stringify(r)}`).toBe(true);

  const contentReadyMs = await api(page, (p) => p.waitContent(20000));
  await api(page, (p) => p.settle(8, 300));

  const log: Array<Record<string, unknown>> = [];
  const shot = async (name: string): Promise<void> => {
    const dataUrl = await api(page, (p) => p.capture());
    writeFileSync(evidencePath('databind-probe-ext', `${name}.png`), Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
  };
  const setAndSettle = async (name: 'num' | 'blend' | 'flag', v: number | boolean) => {
    const back = await page.evaluate(([n, x]) => (window as unknown as { __probeExt: ProbeExtApi }).__probeExt.set(n as 'num', x as number), [name, v] as const);
    expect(back, `${name} 寫入後立即讀回`).toBe(v);
    await api(page, (p) => p.settle(10, 300));
    return api(page, (p) => p.readPixels());
  };
  const check = (id: string, px: Px, want: Record<string, 'on' | 'off' | 'mid'>) => {
    const observed: Record<string, string> = {};
    for (const k of Object.keys(ON)) observed[k] = state(px, k);
    log.push({ id, want, observed, blocks: px.blocks, blendX: px.blendX });
    for (const [k, w] of Object.entries(want)) expect(observed[k], `${id}：${k} 應為 ${w}，rgb=${JSON.stringify(px.blocks[k])}`).toBe(w);
  };

  // 基準
  let px = await api(page, (p) => p.readPixels());
  check('base', px, { lt: 'off', gte: 'off', ne: 'on', bool: 'off', trig: 'off', dur: 'off' });
  expect(Math.abs(px.blendX! - 128), `base blendX=${px.blendX}`).toBeLessThanOrEqual(3);
  await shot('base');

  // 項目 4＋6：lessThan／notEqual／greaterThanOrEqual，多 Layer 共讀 num
  px = await setAndSettle('num', -1);
  check('op_lessThan(num=-1)', px, { lt: 'on', gte: 'off', ne: 'on' });
  await shot('num_m1');
  px = await setAndSettle('num', 6);
  check('op_gte_boundary(num=6)', px, { lt: 'off', gte: 'on', ne: 'on' });
  px = await setAndSettle('num', 7);
  check('op_gte(num=7)', px, { lt: 'off', gte: 'on', ne: 'on' });
  px = await setAndSettle('num', 1);
  check('op_equal1(num=1)', px, { lt: 'off', gte: 'off', ne: 'off' });
  await shot('num_1');
  px = await setAndSettle('num', -1);
  px = await setAndSettle('num', 0);
  check('op_back(num=-1→0)', px, { lt: 'off', ne: 'on' });

  // 項目 1：Boolean
  px = await setAndSettle('flag', true);
  check('bool_true', px, { bool: 'on' });
  await shot('flag_true');
  px = await setAndSettle('flag', false);
  check('bool_back_false', px, { bool: 'off' });

  // 項目 2：Trigger（觸發 → 畫面 on → 單次播畢回 off → 再觸發 → on）
  const fireSamples = async (ms: number) => api(page, (p, a: number) => p.sample(a, 'fire'), ms);
  let s = await fireSamples(2500);
  const trigOn1 = s.some((x) => state(x, 'trig') === 'on');
  log.push({ id: 'trigger_fire', samples: s.length, sawOn: trigOn1, finalTrig: state(s[s.length - 1]!, 'trig') });
  expect(trigOn1, 'Trigger 觸發後 trig 方塊應出現 on').toBe(true);
  await api(page, (p) => p.settle(10, 1500));
  px = await api(page, (p) => p.readPixels());
  check('trigger_returns', px, { trig: 'off' });
  s = await fireSamples(2500);
  const trigOn2 = s.some((x) => state(x, 'trig') === 'on');
  log.push({ id: 'trigger_refire', samples: s.length, sawOn: trigOn2 });
  expect(trigOn2, 'Trigger 第二次觸發應再度 on').toBe(true);
  await api(page, (p) => p.settle(10, 1500));
  // 閘控：flag=true 時 fire 不觸發
  await setAndSettle('flag', true);
  s = await fireSamples(1500);
  const gatedFlag = s.every((x) => state(x, 'trig') === 'off');
  log.push({ id: 'trigger_gated_flag', sawOnAny: !gatedFlag });
  expect(gatedFlag, 'flag=true 時 Trigger 不應觸發').toBe(true);
  await setAndSettle('flag', false);
  await setAndSettle('num', 2);
  s = await fireSamples(1500);
  const gatedNum = s.every((x) => state(x, 'trig') === 'off');
  log.push({ id: 'trigger_gated_num2', sawOnAny: !gatedNum });
  expect(gatedNum, 'num=2（notEqual 2 不成立）時 Trigger 不應觸發').toBe(true);
  await setAndSettle('num', 0);

  // 項目 5：非零 duration（500 ms）過渡：num 0 → 5，連續取樣應見 off → mid → on
  await api(page, (p) => p.settle(10, 500));
  s = await api(page, (p) => p.sample(1500, { name: 'num', value: 5 }));
  const durStates = s.map((x) => state(x, 'dur'));
  const sawMid = durStates.includes('mid');
  const lastDur = durStates[durStates.length - 1];
  log.push({ id: 'duration_forward', samples: s.length, sawMid, first: durStates[0], last: lastDur, midCount: durStates.filter((d) => d === 'mid').length });
  expect(durStates[0]).toBe('off');
  expect(sawMid, '非零 duration 應有過渡中（mid）樣本').toBe(true);
  expect(lastDur).toBe('on');
  await shot('duration_end');
  s = await api(page, (p) => p.sample(1500, { name: 'num', value: 0 }));
  const durBack = s.map((x) => state(x, 'dur'));
  log.push({ id: 'duration_backward', samples: s.length, sawMid: durBack.includes('mid'), first: durBack[0], last: durBack[durBack.length - 1] });
  expect(durBack.includes('mid'), '反向過渡中應有 mid 樣本').toBe(true);
  expect(durBack[durBack.length - 1]).toBe('off');

  // 項目 3：BlendState1DViewModel
  const blendCases: Array<[number, [number, number]]> = [[-1, [29, 35]], [-0.5, [33, 127]], [0, [125, 131]], [0.5, [129, 223]], [1, [221, 227]]];
  for (const [v, [lo, hi]] of blendCases) {
    px = await setAndSettle('blend', v);
    log.push({ id: `blend_${v}`, blendX: px.blendX, range: [lo, hi] });
    expect(px.blendX, `blend=${v} 找不到 blend 塊`).not.toBeNull();
    expect(px.blendX!, `blend=${v} x=${px.blendX}`).toBeGreaterThanOrEqual(lo);
    expect(px.blendX!, `blend=${v} x=${px.blendX}`).toBeLessThanOrEqual(hi);
    await shot(`blend_${v}`);
  }
  // 執行中改值 0 → -1
  await setAndSettle('blend', 0);
  px = await setAndSettle('blend', -1);
  expect(px.blendX!, `blend 執行中改值 x=${px.blendX}`).toBeLessThanOrEqual(35);

  const warnings = await api(page, (p) => p.getWarnings());
  const inPageErrors = await api(page, (p) => p.getPageErrors());
  const allWarnings = [...consoleWarnings, ...warnings];
  const deprecated = allWarnings.filter((w) => /deprecat/i.test(w));
  const readbackNoise = allWarnings.filter((w) => /GL Driver Message .*GPU stall due to ReadPixels/.test(w));
  const rivePageWarnings = allWarnings.filter((w) => !readbackNoise.includes(w));

  writeJson('databind-probe-ext/result.json', {
    runtimeVersion: diag.runtimeVersion,
    properties: diag.properties,
    contentReadyMs,
    assetRows,
    allAssets: assets,
    log,
    deprecated,
    readbackNoiseWarnings: readbackNoise,
    rivePageWarnings,
    pageErrors: [...pageErrors, ...inPageErrors],
  });

  expect(deprecated, `deprecated 警告：${JSON.stringify(deprecated)}`).toHaveLength(0);
  expect(rivePageWarnings, `console.warn：${JSON.stringify(rivePageWarnings)}`).toHaveLength(0);
  expect([...pageErrors, ...inPageErrors], 'pageerror／console.error').toHaveLength(0);
});
