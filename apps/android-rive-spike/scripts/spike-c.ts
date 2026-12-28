/**
 * 階段 C 實機驗證驅動程式（電腦端）。
 *
 * 前置：App 已安裝並啟動（debug 版需 Metro 與 `adb reverse tcp:8081 tcp:8081`）、
 * 已執行 `prepare-assets.ts precompose` 與 `push`、手機解鎖且 App 在前景。
 *
 * 用法（Repo 根目錄）：
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/spike-c.ts c0 --serial <序號> --out <證據目錄>
 *
 * 結果寫入 `--out`（預設 apps/android-rive-spike/build/spike-c/evidence，已被 .gitignore 忽略）。
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pngjs from 'pngjs';
import { INJECT_SLOT_NAMES, VARIANT_IDS, VM_PROPERTIES, slotUniqueName } from '../src/contract';
import {
  ACTIVITY,
  BUILD_DIR,
  LogcatWatcher,
  adb,
  argValue,
  deviceInfo,
  ensureDir,
  loadAndWait,
  measureFps,
  meminfo,
  pidOf,
  probeVmProperties,
  screencap,
  sleep,
  writeCsv,
  writeJson,
  type SpikeEvent,
} from './spike-c-lib';

import { c1, c4, c6, slots17 } from './spike-c-verify';

const { PNG } = pngjs;

const OUT = argValue('out') ?? join(BUILD_DIR, 'evidence');

function registeredFromRaw(raw: readonly string[]): { registered: string[]; failed: string[]; registering: string[] } {
  const registered: string[] = [];
  const failed: string[] = [];
  const registering: string[] = [];
  for (const line of raw) {
    let m = /AssetLoader.*Image '([^']+)' registered/.exec(line);
    if (m) registered.push(m[1]!);
    m = /AssetLoader.*Failed to (?:load|update) asset '([^']+)'/.exec(line);
    if (m) failed.push(m[1]!);
    m = /AssetLoader.*Registering IMAGE asset '([^']+)'/.exec(line);
    if (m) registering.push(m[1]!);
  }
  return { registered, failed, registering };
}

async function c0(): Promise<void> {
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const result: Record<string, unknown> = { device: deviceInfo(), startedAt: new Date().toISOString() };
  try {
    // 1. 正向：uniqueName 鍵值載入 cream_tabby
    const ok = await loadAndWait(w, { variant: 'cream_tabby' });
    await sleep(2500);
    screencap(join(OUT, 'c0', 'c0-load-unique.png'));
    const begin = w.events.find((e) => e.event === 'LOAD_BEGIN' && e.data.runId === ok.runId);
    result.positive = {
      backend: begin?.data.backend ?? null,
      fileOk: ok.fileOk.data,
      viewReady: ok.ready?.data ?? null,
      riveErrors: ok.events.filter((e) => e.event === 'RIVE_ERROR').map((e) => e.data),
      slotPreflight: ok.events.filter((e) => e.event === 'SLOT_PREFLIGHT').map((e) => ({ slot: e.data.slot, status: e.data.status, bytes: e.data.bytes })),
      assetLoader: registeredFromRaw(w.raw.slice(ok.rawFrom)),
      nativeConfigure: w.raw.slice(ok.rawFrom).filter((l) => /RiveReactNativeView.*configure: artboard=/.test(l)),
      screenshot: 'c0/c0-load-unique.png',
    };

    // 2. 對照：以資產名稱（slot_head…）為鍵值
    const byName = await loadAndWait(w, { variant: 'cream_tabby', keyMode: 'name' });
    await sleep(2500);
    screencap(join(OUT, 'c0', 'c0-load-name-keys.png'));
    result.nameKeys = {
      fileOk: byName.fileOk.data,
      viewReady: byName.ready?.data ?? null,
      assetLoader: registeredFromRaw(w.raw.slice(byName.rawFrom)),
      screenshot: 'c0/c0-load-name-keys.png',
      note: '鍵值為資產名稱時，槽位圖都註冊成功，但畫面不套用（只剩內嵌線稿）',
    };

    // 3. 負向：錯誤的 State Machine／Artboard 名稱
    const badSm = await loadAndWait(w, { variant: 'cream_tabby', sm: 'NoSuchSM' });
    await sleep(2500);
    screencap(join(OUT, 'c0', 'c0-bad-state-machine.png'));
    result.badStateMachine = {
      viewReady: badSm.ready?.data ?? null,
      riveErrors: w.events.slice(0).filter((e) => e.event === 'RIVE_ERROR' && e.data.runId === badSm.runId).map((e) => e.data),
      native: w.raw.slice(badSm.rawFrom).filter((l) => /RiveReactNativeView|State machine|state machine/i.test(l)).slice(0, 10),
    };
    const badAb = await loadAndWait(w, { variant: 'cream_tabby', artboard: 'NoSuchArtboard' });
    await sleep(2500);
    result.badArtboard = {
      viewReady: badAb.ready?.data ?? null,
      riveErrors: w.events.filter((e) => e.event === 'RIVE_ERROR' && e.data.runId === badAb.runId).map((e) => e.data),
      native: w.raw.slice(badAb.rawFrom).filter((l) => /RiveReactNativeView|artboard/i.test(l)).slice(0, 10),
    };

    // 4. CatMainVM 屬性探測（回到正向載入；單一 probe 命令，App 對 12 個 VM 屬性各以預設值寫入並讀回）
    await loadAndWait(w, { variant: 'cream_tabby' });
    await sleep(1500);
    const probed = await probeVmProperties(w);
    result.vmProbe = probed.events.map((e) => ({ name: e.data.name, type: e.data.type, op: e.data.op, written: e.data.written ?? null, readBack: e.data.readBack ?? null, ok: e.data.ok, error: typeof e.data.error === 'string' ? e.data.error : null }));
    result.vmProbeSummary = { expected: VM_PROPERTIES.length, reported: probed.events.length, appTotal: probed.total };
  } finally {
    w.stop();
  }
  result.finishedAt = new Date().toISOString();
  writeJson(join(OUT, 'c0', 'c0-result.json'), result);
  console.log(JSON.stringify(result, null, 2).slice(0, 6000));
}


// ---------------------------------------------------------------------------
// C2：模式 A 槽位注入（4 外觀 × 33 槽）＋負向測試
// ---------------------------------------------------------------------------

interface SlotRow {
  slot: string;
  status: string;
  source: string;
  key: string | null;
  width: number | null;
  height: number | null;
  checkMs: number | null;
  reason: string | null;
}

function slotRows(events: readonly SpikeEvent[]): SlotRow[] {
  return events
    .filter((e) => e.event === 'SLOT_PREFLIGHT')
    .map((e) => ({
      slot: String(e.data.slot),
      status: String(e.data.status),
      source: String(e.data.source),
      key: (e.data.key as string | null) ?? null,
      width: (e.data.width as number | null) ?? null,
      height: (e.data.height as number | null) ?? null,
      checkMs: (e.data.checkMs as number | null) ?? null,
      reason: (e.data.reason as string | null) ?? null,
    }));
}

/**
 * Logcat 交叉核對：App 判定 loaded 的槽位，Runtime 必須有對應鍵值的 registered 紀錄，且不得有解碼失敗或載入失敗。
 * 不得 fail-open（N-6）：`consistent` 同時要求
 *  - 沒有 `Failed to load/update asset`（`failedLoad`）；
 *  - Logcat 字串格式可辨識：只要 App 有交出任何 loaded 槽位，就必須讀到至少相同數量的 registered 紀錄，
 *    以及相同數量的 Registering 紀錄（格式一旦改變，registered／registering 為 0，結果會偏向「不一致」而非「通過」）。
 */
function crossCheck(rows: readonly SlotRow[], raw: readonly string[]) {
  const reg = registeredFromRaw(raw);
  const decodeFailures = raw.filter((l) => /Failed to decode image|decodeToRGBA returned null/.test(l)).length;
  const loadedKeys = rows.filter((r) => r.status === 'loaded').map((r) => r.key!);
  const notRegistered = loadedKeys.filter((k) => !reg.registered.includes(k));
  const unexpected = reg.registered.filter((k) => !loadedKeys.includes(k));
  const formatRecognized = loadedKeys.length === 0 || (reg.registered.length >= loadedKeys.length && reg.registering.length >= loadedKeys.length);
  const consistent = formatRecognized && notRegistered.length === 0 && decodeFailures === 0 && reg.failed.length === 0;
  return { registered: reg.registered.length, registering: reg.registering.length, failedLoad: reg.failed, decodeFailures, notRegistered, unexpectedRegistered: unexpected, formatRecognized, consistent };
}

async function loadCase(w: LogcatWatcher, name: string, params: Parameters<typeof loadAndWait>[1], shot: string) {
  const r = await loadAndWait(w, params);
  await sleep(2500);
  screencap(join(OUT, shot));
  const rows = slotRows(r.events);
  const summary = r.events.find((e) => e.event === 'SLOT_SUMMARY')?.data ?? null;
  return {
    name,
    params,
    summary,
    fileEvent: r.fileOk.event,
    fileLoad: r.fileOk.data,
    viewReady: r.ready?.data ?? null,
    riveErrors: r.events.filter((e) => e.event === 'RIVE_ERROR').map((e) => e.data.message),
    rows,
    logcat: crossCheck(rows, w.raw.slice(r.rawFrom)),
    screenshot: shot,
  };
}

async function c2(): Promise<void> {
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const variants = [];
  const csvRows: unknown[][] = [];
  try {
    for (const v of VARIANT_IDS) {
      const res = await loadCase(w, v, { variant: v }, `c2/c2-${v}.png`);
      variants.push(res);
      for (const r of res.rows) csvRows.push([v, r.slot, slotUniqueName(r.slot as never), r.status, r.width, r.height, r.checkMs?.toFixed(1), r.reason ?? '']);
    }
    const negDefs: Array<{ name: string; params: Parameters<typeof loadAndWait>[1]; expect: Record<string, string>; expectOthers: string; expectLoadError?: boolean }> = [
      { name: 'skip-slot_head（未提供來源）', params: { variant: 'cream_tabby', skip: 'slot_head' }, expect: { slot_head: 'missing' }, expectOthers: 'loaded' },
      { name: 'absent-slot_nose（檔案不存在）', params: { variant: 'cream_tabby', absent: 'slot_nose' }, expect: { slot_nose: 'missing' }, expectOthers: 'loaded' },
      { name: 'corrupt-slot_tail（損毀 PNG）', params: { variant: 'cream_tabby', corrupt: 'slot_tail' }, expect: { slot_tail: 'error' }, expectOthers: 'loaded' },
      { name: 'combo（skip ear_L＋absent nose＋corrupt tail、eye_iris_R）', params: { variant: 'tortoiseshell', skip: 'slot_ear_L', absent: 'slot_nose', corrupt: 'slot_tail,slot_eye_iris_R' }, expect: { slot_ear_L: 'missing', slot_nose: 'missing', slot_tail: 'error', slot_eye_iris_R: 'error' }, expectOthers: 'loaded' },
      { name: 'riv-sha-mismatch（.riv 與對照表不符的保護路徑）', params: { variant: 'cream_tabby', expectRivSha: '0'.repeat(64) }, expect: {}, expectOthers: 'error' },
      { name: 'name-keys（鍵值不是 uniqueName）', params: { variant: 'cream_tabby', keyMode: 'name' }, expect: {}, expectOthers: 'error' },
      { name: 'absent-face-line（缺必備線稿，拒絕載入）', params: { variant: 'cream_tabby', absent: 'mouth_expr__yawn__linework' }, expect: { mouth_expr__yawn__linework: 'missing' }, expectOthers: 'loaded', expectLoadError: true },
    ];
    const negatives = [];
    for (const [i, n] of negDefs.entries()) {
      const res = await loadCase(w, n.name, n.params, `c2/c2-negative-${i + 1}.png`);
      const mismatches = res.rows
        .map((r) => ({ slot: r.slot, expected: n.expect[r.slot] ?? n.expectOthers, actual: r.status }))
        .filter((m) => m.expected !== m.actual);
      const silent = res.rows.filter((r) => r.status !== 'loaded' && !r.reason);
      const fileEventOk = res.fileEvent === (n.expectLoadError ? 'LOAD_FILE_ERROR' : 'LOAD_FILE_OK');
      negatives.push({ ...res, expect: n.expect, expectOthers: n.expectOthers, mismatches, silentFailures: silent.length, verdict: fileEventOk && mismatches.length === 0 && silent.length === 0 ? 'PASS' : 'FAIL' });
    }
    // 收尾：回到正常外觀
    await loadAndWait(w, { variant: 'cream_tabby' });
    writeJson(join(OUT, 'c2', 'c2-slots.json'), {
      uniqueNameTable: INJECT_SLOT_NAMES.map((s) => ({ slot: s, uniqueName: slotUniqueName(s) })),
      variants: variants.map((v) => ({ ...v, verdict: v.rows.length === INJECT_SLOT_NAMES.length && v.rows.every((r) => r.status === 'loaded') && v.logcat.consistent ? 'PASS' : 'FAIL' })),
    });
    writeJson(join(OUT, 'c2', 'c2-negative.json'), negatives);
    writeCsv(join(OUT, 'c2', 'c2-slots.csv'), ['variant', 'slot', 'uniqueName', 'status', 'width', 'height', 'checkMs', 'reason'], csvRows);
    console.log(JSON.stringify({ variants: variants.map((v) => [v.name, v.summary, v.logcat.consistent]), negatives: negatives.map((n) => [n.name, n.verdict, n.summary, n.logcat]) }, null, 1));
  } finally {
    w.stop();
  }
}

// ---------------------------------------------------------------------------
// C5：生命週期
// ---------------------------------------------------------------------------

function memRow(label: string) {
  const m = meminfo();
  return { label, at: new Date().toISOString(), pid: pidOf(), totalPssKb: m.totalPssKb, nativeHeapPssKb: m.nativeHeapPssKb, javaHeapPssKb: m.javaHeapPssKb, graphicsPssKb: m.graphicsPssKb, totalRssKb: m.totalRssKb, raw: m.raw };
}

function bringToFront(): void {
  adb(['shell', `am start -n ${ACTIVITY}`], { allowFail: true });
}

function fatalSince(raw: readonly string[], pid: number | null): string[] {
  return raw.filter((l) => /FATAL EXCEPTION|Fatal signal|ANR in com\.shinuan/.test(l) && (pid === null || l.includes(String(pid)) || /ANR/.test(l)));
}

async function c5(): Promise<void> {
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const out: Record<string, unknown> = {};
  const mem: ReturnType<typeof memRow>[] = [];
  const origTimeout = adb(['shell', 'settings get system screen_off_timeout']).trim();
  try {
    bringToFront();
    await sleep(1500);
    await loadAndWait(w, { variant: 'cream_tabby' });
    await sleep(2000);
    const pid0 = pidOf();
    mem.push(memRow('baseline'));

    // 背景／恢復 ×3
    const bg = [];
    for (let i = 1; i <= 3; i++) {
      adb(['shell', 'input keyevent KEYCODE_HOME']);
      await sleep(3000);
      const inBg = memRow(`background-${i}`);
      mem.push(inBg);
      const from = w.mark();
      bringToFront();
      await sleep(3000);
      const shot = screencap(join(OUT, 'c5', `c5-resume-${i}.png`));
      bg.push({ rep: i, pidBefore: pid0, pidAfter: pidOf(), samePid: pidOf() === pid0, reloadedOnResume: w.events.slice(from).some((e) => e.event === 'LOAD_BEGIN'), riveErrors: w.events.slice(from).filter((e) => e.event === 'RIVE_ERROR').length, screenshot: shot.replace(OUT, '').replace(/^[\\/]/, '') });
      mem.push(memRow(`resumed-${i}`));
    }
    out.backgroundResume = bg;

    // 螢幕關閉／開啟 ×3
    const scr = [];
    for (let i = 1; i <= 3; i++) {
      adb(['shell', 'input keyevent KEYCODE_SLEEP']);
      await sleep(3000);
      const wake = adb(['shell', 'dumpsys power | grep -m1 mWakefulness=']).trim();
      adb(['shell', 'input keyevent KEYCODE_WAKEUP']);
      await sleep(1000);
      adb(['shell', 'wm dismiss-keyguard'], { allowFail: true });
      await sleep(1500);
      bringToFront();
      await sleep(2500);
      const shot = screencap(join(OUT, 'c5', `c5-screen-on-${i}.png`));
      const locked = adb(['shell', 'dumpsys window | grep -m1 -E "mDreamingLockscreen|isKeyguardShowing|mShowingLockscreen"'], { allowFail: true }).trim();
      scr.push({ rep: i, wakefulnessWhileOff: wake, keyguardAfter: locked, samePid: pidOf() === pid0, screenshot: shot.replace(OUT, '').replace(/^[\\/]/, '') });
      mem.push(memRow(`screen-on-${i}`));
    }
    out.screenOffOn = scr;

    // 轉向（自動旋轉已由執行者暫時關閉；此處切換 user_rotation，結束回到直向）
    const rot = [];
    for (const [label, r] of [['landscape', 1], ['portrait', 0]] as const) {
      const from = w.mark();
      adb(['shell', `settings put system user_rotation ${r}`]);
      await sleep(3500);
      const shot = screencap(join(OUT, 'c5', `c5-rotate-${label}.png`));
      const layouts = w.events.slice(from).filter((e) => e.event === 'LAYOUT').map((e) => e.data);
      rot.push({ label, userRotation: r, samePid: pidOf() === pid0, layouts, reloaded: w.events.slice(from).some((e) => e.event === 'LOAD_BEGIN'), riveErrors: w.events.slice(from).filter((e) => e.event === 'RIVE_ERROR').length, screenshot: shot.replace(OUT, '').replace(/^[\\/]/, '') });
    }
    out.rotation = rot;

    // 重新載入 ×10（每次先釋放前一個 Rive 檔案與 View）
    const reload = [];
    for (let i = 1; i <= 10; i++) {
      // released 逐輪判定（N-12）：只看本輪載入開始後才出現的 RELEASED（釋放的是上一輪的檔案），不使用累計事件
      const fromRound = w.mark();
      const r = await loadAndWait(w, { variant: VARIANT_IDS[i % 4]! });
      await sleep(2000);
      const roundEvents = w.events.slice(fromRound);
      const m = memRow(`reload-${i}`);
      mem.push(m);
      reload.push({ rep: i, variant: VARIANT_IDS[i % 4], fileLoadMs: r.fileOk.data.fileLoadMs, firstFrameMs: r.ready?.data.sinceLoadStartMs ?? null, released: roundEvents.some((e) => e.event === 'RELEASED'), releaseErrors: roundEvents.filter((e) => e.event === 'RELEASE_ERROR').length, totalPssKb: m.totalPssKb, graphicsPssKb: m.graphicsPssKb, nativeHeapPssKb: m.nativeHeapPssKb });
    }
    out.reload = reload;
    out.releasedEvents = w.events.filter((e) => e.event === 'RELEASED' || e.event === 'RELEASE_ERROR').map((e) => ({ event: e.event, ...e.data }));
    // 卸載後記憶體
    const fromU = w.mark();
    adb(['shell', `am start -a android.intent.action.VIEW -d 'shinuanspike://c?cmd=unload' com.shinuan.rivespike`]);
    await w.waitFor((e) => e.event === 'RELEASED' || e.event === 'RELEASE_ERROR', 10_000, fromU).catch(() => null);
    await sleep(3000);
    mem.push(memRow('after-unload'));
    await loadAndWait(w, { variant: 'cream_tabby' });
    await sleep(2000);
    mem.push(memRow('reloaded-after-unload'));
    out.fatal = fatalSince(w.raw, pid0);
    out.pidStable = pidOf() === pid0;
    out.origScreenOffTimeout = origTimeout;
  } finally {
    w.stop();
  }
  writeJson(join(OUT, 'c5', 'c5-lifecycle.json'), out);
  writeCsv(join(OUT, 'c5', 'c5-meminfo.csv'), ['label', 'at', 'pid', 'totalPssKb', 'nativeHeapPssKb', 'javaHeapPssKb', 'graphicsPssKb', 'totalRssKb'], mem.map((m) => [m.label, m.at, m.pid, m.totalPssKb, m.nativeHeapPssKb, m.javaHeapPssKb, m.graphicsPssKb, m.totalRssKb]));
  for (const m of mem.filter((x) => ['baseline', 'reload-10', 'after-unload'].includes(x.label))) writeFileSync(join(OUT, 'c5', `c5-dumpsys-meminfo-${m.label}.txt`), m.raw);
  console.log(JSON.stringify({ ...out, mem: mem.map((m) => [m.label, m.pid, m.totalPssKb, m.graphicsPssKb]) }, null, 1).slice(0, 8000));
}

// ---------------------------------------------------------------------------
// C7：效能 baseline（各 3 次，只記錄）
// ---------------------------------------------------------------------------

function amStartW(): { totalTime: number | null; launchState: string | null } {
  const o = adb(['shell', `am start -W -n ${ACTIVITY}`]);
  const t = /TotalTime:\s*(\d+)/.exec(o);
  const s = /LaunchState:\s*(\w+)/.exec(o);
  return { totalTime: t ? Number(t[1]) : null, launchState: s ? s[1]! : null };
}

async function c7(): Promise<void> {
  const soakMs = Number(argValue('soak-ms') ?? 300_000);
  const fpsMs = Number(argValue('fps-ms') ?? 30_000);
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const out: Record<string, unknown> = { definitions: {
    coldStartTotalTimeMs: '`am force-stop` 後 `am start -W` 的 TotalTime（Activity 首次繪製）',
    coldStartToRiveFirstFrameMs: '電腦端：送出 am start 到收到 App 的 VIEW_READY（含 debug 版向 Metro 取 bundle 與 adb／Logcat 延遲）',
    appLoadToFirstFrameMs: 'App 內：開始載入（檔案檢查＋.riv＋33 圖註冊）到 Rive 第一個影格繪出（awaitViewReady，原生端於第一次 draw 完成時 resolve）',
    fileLoadMs: 'RiveFileFactory.fromFileURL（讀 .riv、33 張圖讀檔＋解碼＋註冊）',
    injectCheckMs: '換圖失敗偵測（33 張 PNG 的 CRC／解壓／系統解碼）＋.riv SHA-256',
    fps: '`dumpsys gfxinfo <pkg>` 的 Total frames rendered：reset 後約每秒取樣；平均＝總影格／經過時間，最低＝各約 1 秒區間的 FPS 最小值',
  } };
  const only = (argValue('only') ?? 'cold,warm,load,fps,soak').split(',');
  const cold = [];
  const warm = [];
  const load = [];
  const fps = [];
  const soak = [];
  try {
    for (let i = 1; i <= 3 && only.includes('cold'); i++) {
      adb(['shell', 'am force-stop com.shinuan.rivespike']);
      await sleep(2000);
      const from = w.mark();
      const t0 = Date.now();
      const s = amStartW();
      const ready = await w.waitFor((e) => e.event === 'VIEW_READY', 60_000, from).catch(() => null);
      const t1 = Date.now();
      const fileOk = w.events.slice(from).find((e) => e.event === 'LOAD_FILE_OK');
      const sum = w.events.slice(from).find((e) => e.event === 'SLOT_SUMMARY');
      cold.push({ rep: i, ...s, coldStartToRiveFirstFrameMs: ready ? t1 - t0 : null, appLoadToFirstFrameMs: ready?.data.sinceLoadStartMs ?? null, fileLoadMs: fileOk?.data.fileLoadMs ?? null, injectCheckMs: sum?.data.checkMs ?? null });
      await sleep(3000);
    }
    for (let i = 1; i <= 3 && only.includes('warm'); i++) {
      adb(['shell', 'input keyevent KEYCODE_HOME']);
      await sleep(3000);
      const s = amStartW();
      warm.push({ rep: i, ...s });
      await sleep(3000);
    }
    for (let i = 1; i <= 3 && only.includes('load'); i++) {
      const r = await loadAndWait(w, { variant: 'cream_tabby' });
      load.push({ rep: i, appLoadToFirstFrameMs: r.ready?.data.sinceLoadStartMs ?? null, fileLoadMs: r.fileOk.data.fileLoadMs, injectCheckMs: r.events.find((e) => e.event === 'SLOT_SUMMARY')?.data.checkMs ?? null });
      await sleep(3000);
    }
    for (let i = 1; i <= 3 && only.includes('fps'); i++) {
      const f = await measureFps(fpsMs);
      fps.push({ rep: i, ...f });
    }
    const pid0 = pidOf();
    for (let i = 1; i <= 3 && only.includes('soak'); i++) {
      const rows = [];
      const chunks = Math.max(1, Math.round(soakMs / fpsMs));
      // soak 是 chunks 段各 fpsMs 的量測，段與段之間有 adb／dumpsys 開銷，故另外記錄實際經過時間（N-12）
      const soakT0 = Date.now();
      for (let k = 0; k < chunks; k++) {
        const f = await measureFps(fpsMs);
        const m = meminfo();
        rows.push({ tSec: (Date.now() - soakT0) / 1000, avgFps: f.avgFps, minFpsPerSecond: f.minFpsPerSecond, frames: f.frames, pid: pidOf(), totalPssKb: m.totalPssKb, graphicsPssKb: m.graphicsPssKb, nativeHeapPssKb: m.nativeHeapPssKb });
      }
      writeCsv(join(OUT, 'c7', `c7-soak-rep${i}.csv`), ['tSec', 'avgFps', 'minFpsPerSecond', 'frames', 'pid', 'totalPssKb', 'graphicsPssKb', 'nativeHeapPssKb'], rows.map((r) => [r.tSec, r.avgFps.toFixed(2), r.minFpsPerSecond?.toFixed(1), r.frames, r.pid, r.totalPssKb, r.graphicsPssKb, r.nativeHeapPssKb]));
      soak.push({ rep: i, segments: chunks, segmentMs: fpsMs, nominalMeasuredMs: chunks * fpsMs, elapsedMs: Date.now() - soakT0, durationMs: Date.now() - soakT0, crashed: rows.some((r) => r.pid !== pid0), pssStartKb: rows[0]?.totalPssKb, pssEndKb: rows[rows.length - 1]?.totalPssKb, pssMaxKb: Math.max(...rows.map((r) => r.totalPssKb ?? 0)), avgFps: rows.reduce((n, r) => n + r.avgFps, 0) / rows.length, minFpsPerSecond: Math.min(...rows.map((r) => r.minFpsPerSecond ?? Infinity)) });
    }
    out.fatal = fatalSince(w.raw, null);
  } finally {
    w.stop();
  }
  Object.assign(out, { device: deviceInfo(), coldStart: cold, warmStart: warm, inAppLoad: load, fps30s: fps.map((f) => ({ ...f })), soak });
  const suffix = only.length === 5 ? '' : `-${only.join('-')}`;
  writeJson(join(OUT, 'c7', `c7-perf${suffix}.json`), out);
  const avg = (xs: Array<number | null | undefined>) => {
    const v = xs.filter((x): x is number => typeof x === 'number');
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  writeCsv(join(OUT, 'c7', `c7-summary${suffix}.csv`), ['metric', 'rep1', 'rep2', 'rep3', 'avg'], [
    ['coldStartTotalTimeMs', ...cold.map((c) => c.totalTime), avg(cold.map((c) => c.totalTime))],
    ['coldStartToRiveFirstFrameMs', ...cold.map((c) => c.coldStartToRiveFirstFrameMs), avg(cold.map((c) => c.coldStartToRiveFirstFrameMs))],
    ['coldAppLoadToFirstFrameMs', ...cold.map((c) => c.appLoadToFirstFrameMs as number), avg(cold.map((c) => c.appLoadToFirstFrameMs as number))],
    ['warmStartTotalTimeMs', ...warm.map((c) => c.totalTime), avg(warm.map((c) => c.totalTime))],
    ['inAppLoadToFirstFrameMs', ...load.map((c) => c.appLoadToFirstFrameMs as number), avg(load.map((c) => c.appLoadToFirstFrameMs as number))],
    ['fileLoadMs(含33圖註冊)', ...load.map((c) => c.fileLoadMs as number), avg(load.map((c) => c.fileLoadMs as number))],
    ['injectCheckMs', ...load.map((c) => c.injectCheckMs as number), avg(load.map((c) => c.injectCheckMs as number))],
    ['fps30sAvg', ...fps.map((f) => f.avgFps.toFixed(2)), avg(fps.map((f) => f.avgFps))],
    ['fps30sMinPerSecond', ...fps.map((f) => f.minFpsPerSecond), avg(fps.map((f) => f.minFpsPerSecond))],
    ['soakAvgFps', ...soak.map((x) => x.avgFps.toFixed(2)), avg(soak.map((x) => x.avgFps))],
    ['soakPssStartKb', ...soak.map((x) => x.pssStartKb), avg(soak.map((x) => x.pssStartKb))],
    ['soakPssEndKb', ...soak.map((x) => x.pssEndKb), avg(soak.map((x) => x.pssEndKb))],
    ['soakCrashed', ...soak.map((x) => x.crashed), ''],
    ['soakElapsedSec（實際經過時間）', ...soak.map((x) => (x.elapsedMs / 1000).toFixed(1)), avg(soak.map((x) => x.elapsedMs / 1000))],
  ]);
  console.log(JSON.stringify({ cold, warm, load, fps: fps.map((f) => [f.avgFps, f.minFpsPerSecond, f.frames]), soak, fatal: out.fatal }, null, 1));
}

// ---------------------------------------------------------------------------
// C8：與 Web Spike 並排（同外觀、idle 中性狀態）
// ---------------------------------------------------------------------------

type Img = InstanceType<typeof PNG>;

function readPng(p: string): Img {
  return PNG.sync.read(readFileSync(p));
}

/** 最近鄰縮放到指定高度。 */
function scaleToHeight(src: Img, h: number): Img {
  const w = Math.max(1, Math.round((src.width * h) / src.height));
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / w));
      const si = (sy * src.width + sx) * 4;
      const di = (y * w + x) * 4;
      out.data[di] = src.data[si]!;
      out.data[di + 1] = src.data[si + 1]!;
      out.data[di + 2] = src.data[si + 2]!;
      out.data[di + 3] = 255;
    }
  }
  return out;
}

function crop(src: Img, x0: number, y0: number, w: number, h: number): Img {
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) src.data.copy(out.data, y * w * 4, ((y0 + y) * src.width + x0) * 4, ((y0 + y) * src.width + x0 + w) * 4);
  return out;
}

function sideBySide(imgs: Img[], h: number, path: string): void {
  const scaled = imgs.map((i) => scaleToHeight(i, h));
  const gap = 16;
  const width = scaled.reduce((n, i) => n + i.width, 0) + gap * (scaled.length - 1);
  const out = new PNG({ width, height: h });
  out.data.fill(255);
  let x = 0;
  for (const s of scaled) {
    for (let y = 0; y < h; y++) s.data.copy(out.data, (y * width + x) * 4, y * s.width * 4, (y + 1) * s.width * 4);
    x += s.width + gap;
  }
  ensureDir(join(path, '..'));
  writeFileSync(path, PNG.sync.write(out));
}

async function c8(): Promise<void> {
  const web = argValue('web-evidence');
  if (!web) throw new Error('請以 --web-evidence <Web Spike QA ac4 證據目錄> 指定');
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const pairs = [];
  try {
    for (const v of VARIANT_IDS) {
      await loadAndWait(w, { variant: v });
      await sleep(3000);
      const p = screencap(join(OUT, 'c8', `c8-android-${v}.png`));
      // Rive 畫面為正方形內容置中：取畫面寬度 1080 的正方形（以截圖中央附近）
      const shot = readPng(p);
      const side = shot.width;
      const y0 = Math.max(0, Math.round(shot.height * 0.47 - side / 2));
      writeFileSync(join(OUT, 'c8', `c8-android-${v}-crop.png`), PNG.sync.write(crop(shot, 0, y0, side, side)));
    }
    const defs: Array<{ name: string; android: string; web: string; note: string }> = [
      { name: 'pure_white-idle', android: 'c8-android-pure_white-crop.png', web: 'pure_white-eyelid-0-neutral.png', note: 'Web：pure_white、眼皮 neutral（Input 中性值）' },
      { name: 'cream_tabby-idle', android: 'c8-android-cream_tabby-crop.png', web: '_cream_tabby-eyelid-sheet.png', note: 'Web：cream_tabby 5 款眼皮總覽（第 1 格為 neutral）；Android 只能呈現預設 neutral' },
      { name: 'cream_tabby-vs-cli-baseline', android: 'c8-android-cream_tabby-crop.png', web: 'cli-baseline-idle-f040.png', note: 'Web 證據中的 Rive CLI 基準（灰階 RAW 母片，idle 第 40 影格）；只比對構圖與位置' },
    ];
    for (const d of defs) {
      const out = join(OUT, 'c8', `c8-side-${d.name}.png`);
      sideBySide([readPng(join(OUT, 'c8', d.android)), readPng(join(web, d.web))], 720, out);
      pairs.push({ ...d, sideBySide: `c8/c8-side-${d.name}.png`, left: 'Android（S21）', right: 'Web Spike（QA head-0a58d678）' });
    }
  } finally {
    w.stop();
  }
  writeJson(join(OUT, 'c8', 'c8-pairs.json'), pairs);
  console.log(JSON.stringify(pairs, null, 1));
}

const cmd = process.argv[2];
const run: Record<string, () => Promise<void>> = { c0, c1, c2, c4, c5, c6, c7, c8, slots17 };
const fn = cmd ? run[cmd] : undefined;
if (!fn) {
  console.error(`用法：spike-c.ts <${Object.keys(run).join('|')}> --serial <序號> [--out <目錄>]`);
  process.exit(2);
}
fn().then(
  () => {
    adb(['shell', 'true']);
  },
  (e: unknown) => {
    console.error(e);
    process.exit(1);
  },
);
