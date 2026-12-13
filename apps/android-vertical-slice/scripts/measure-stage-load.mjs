#!/usr/bin/env node
/**
 * SHINUAN-VS-ANDROID-PERF-01（Issue #182 第一段）：S21 首次舞台載入分段量測腳本（debug／release 皆可）。
 *
 * 只量測、不優化；與 verify-s21.mjs 獨立，不影響既有 debug 驗收流程。
 * 純 Node（無第三方套件），以 adb 驅動 `shinuanvslice://c` deep link，讀 Logcat：
 *   - `[ShinuanVS] DEEPLINK {...}`（adopt 接獲，以 `logcat -v epoch` 裝置時間為準）
 *   - `[ShinuanVS] STAGE_TIMING {...}`（App 內分段計時，endStage 時輸出）
 *   - `Registering IMAGE asset`（PIT-015：Rive 換圖佐證，數量應等於槽位數）
 * D7 口徑：adoptReceivedToStageTimingLogMs（adopt 接獲→STAGE_TIMING 輸出，同一裝置時鐘）減去
 * App 內 stageReadyAfterAdoptMs，即「領養→開始合成」之未涵蓋轉場時間 transitionMs。
 *
 * 用法：
 *   node apps/android-vertical-slice/scripts/measure-stage-load.mjs --variant debug|measure|release [--runs 3] [--out <目錄>]
 *        [--apk <路徑>] [--skip-install] [--metro-port 8081] [--timeout-s 420] [--mem [--mem-interval-ms 2000]]
 * --mem：舞台載入期間定時取樣 `dumpsys meminfo`，每輪 memory 欄位記錄 TOTAL PSS／Java Heap／Native Heap 峰值與取樣間隔。
 * 每輪一律記錄載入前後 PID（不一致即失敗，PIT-009）與 logcat 是否出現 OutOfMemoryError（出現即失敗）。
 * debug 版需 Metro 已在執行（本腳本只檢查、不啟動）；release 版不需 Metro。
 * 結束碼：0＝全部量測完成；1＝至少一輪失敗；2＝前置條件不符。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemTracker, hasOom, parseMeminfo, parsePid, pidStable } from './mem-sample-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(HERE, '..');
const PACKAGE = 'com.shinuan.vslice';
const EXPECTED_MODEL = 'SM_G9980';
const TAG = '[ShinuanVS] ';
const EXPECTED_IMAGE_SLOTS = 17;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`--${name} 缺少值`);
  return v;
}
const flag = (name) => process.argv.includes(`--${name}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VARIANT = arg('variant', 'debug');
if (!['debug', 'release', 'measure'].includes(VARIANT)) throw new Error('--variant 必須是 debug、release 或 measure');
const MEM = flag('mem'); // #190：載入期間取樣 dumpsys meminfo（不加旗標則不取樣）
const MEM_INTERVAL_MS = Number(arg('mem-interval-ms', '2000'));
if (!Number.isFinite(MEM_INTERVAL_MS) || MEM_INTERVAL_MS < 500) throw new Error('--mem-interval-ms 必須 ≥ 500');
const RUNS = Number(arg('runs', '3'));
const METRO_PORT = Number(arg('metro-port', '8081'));
const TIMEOUT_S = Number(arg('timeout-s', '420'));
const APK = resolve(arg('apk', join(APP_DIR, 'android', 'app', 'build', 'outputs', 'apk', VARIANT, `app-${VARIANT}.apk`)));
const OUT = resolve(arg('out', join(APP_DIR, 'build', 'measure-stage-load', `${VARIANT}-${Date.now()}`)));
if (!Number.isInteger(RUNS) || RUNS < 1) throw new Error('--runs 必須是 ≥ 1 的整數');

class Prereq extends Error {}

function adbBin() {
  if (process.env.ADB) return process.env.ADB;
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (home) {
    const p = join(home, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
    if (existsSync(p)) return p;
  }
  return 'adb';
}
let SERIAL = null;
function adb(args, { timeoutMs = 60_000, allowFail = false } = {}) {
  const full = SERIAL ? ['-s', SERIAL, ...args] : args;
  try {
    return execFileSync(adbBin(), full, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (allowFail) return '';
    throw e;
  }
}
const shell = (cmd, o) => adb(['shell', cmd], o);

function detectDevice() {
  const lines = execFileSync(adbBin(), ['devices'], { encoding: 'utf8' }).split(/\r?\n/).slice(1).filter((l) => /\sdevice$/.test(l.trim()));
  if (lines.length !== 1) throw new Prereq(`需要恰好 1 台 adb 裝置，實際 ${lines.length}`);
  SERIAL = lines[0].split(/\s+/)[0];
  const model = shell('getprop ro.product.model').trim().replace(/-/g, '_');
  if (model !== EXPECTED_MODEL) throw new Prereq(`裝置型號 ${model} ≠ ${EXPECTED_MODEL}`);
  return model;
}

function metroUp() {
  return new Promise((res) => {
    const req = httpGet({ host: '127.0.0.1', port: METRO_PORT, path: '/status', timeout: 3000 }, (r) => {
      let b = '';
      r.on('data', (d) => (b += d));
      r.on('end', () => res(b.includes('packager-status:running')));
    });
    req.on('error', () => res(false));
    req.on('timeout', () => {
      req.destroy();
      res(false);
    });
  });
}

/** 解析 `logcat -v epoch -d`：回傳 { t（裝置 epoch 毫秒）, event, data }。 */
function parseEvents(log) {
  const out = [];
  for (const line of log.split(/\r?\n/)) {
    const i = line.indexOf(TAG);
    if (i < 0) continue;
    const m = /^\s*(\d+)\.(\d{3})\s/.exec(line);
    if (!m) continue;
    const t = Number(m[1]) * 1000 + Number(m[2]);
    const rest = line.slice(i + TAG.length);
    const sp = rest.indexOf(' ');
    const event = sp < 0 ? rest.trim() : rest.slice(0, sp);
    const body = sp < 0 ? '' : rest.slice(sp + 1);
    const j = body.lastIndexOf('}');
    let data = null;
    if (body.startsWith('{') && j >= 0) {
      try {
        data = JSON.parse(body.slice(0, j + 1));
      } catch {
        continue; // 半行
      }
    }
    out.push({ t, event, data });
  }
  return out;
}
const readEvents = () => parseEvents(adb(['logcat', '-v', 'epoch', '-d'], { allowFail: true, timeoutMs: 120_000 }));

function sendDeepLink(name, params = {}) {
  const q = Object.entries({ cmd: name, ...params })
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  shell(`am start -a android.intent.action.VIEW -d 'shinuanvslice://c?${q}' ${PACKAGE}`);
}

/** 送指令並等對應 DEEPLINK_RESULT（只看指令送出後出現者）。 */
async function cmd(name, params, timeoutMs, since) {
  sendDeepLink(name, params);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const ev = readEvents().find((e) => e.event === 'DEEPLINK_RESULT' && e.data?.cmd === name && e.t >= since);
    if (ev) return { ...ev, hostMs: Date.now() - t0 };
    await sleep(500);
  }
  return null;
}

const testModeInfo = { original: undefined, set: null, readBack: null, restored: null };
function deviceMsSince() {
  return Number(shell('date +%s%3N').trim()) - 1000;
}

async function runOnce(n) {
  const res = { run: n, variant: VARIANT, status: 'FAIL', failure: null };
  const fail = (m) => {
    res.failure = m;
    return res;
  };
  shell(`am force-stop ${PACKAGE}`);
  adb(['logcat', '-G', '16M'], { allowFail: true });
  adb(['logcat', '-c'], { allowFail: true });
  shell('input keyevent KEYCODE_WAKEUP', { allowFail: true });
  shell('wm dismiss-keyguard', { allowFail: true });
  const startOut = shell(`am start -W -n ${PACKAGE}/.MainActivity`);
  res.amTotalTimeMs = Number(/TotalTime:\s*(\d+)/.exec(startOut)?.[1] ?? NaN);
  const tLaunch = Date.now();

  // 等 JS 就緒（read 可回應）
  let ready = null;
  while (Date.now() - tLaunch < 240_000 && !ready) {
    ready = await cmd('read', {}, 8000, 0);
    if (!ready) await sleep(1000);
  }
  if (!ready) return fail('240s 內 read 無回應（App 未就緒）');
  res.appReadyHostMs = Date.now() - tLaunch;

  // R1 測試模式：量測前記錄原值、開啟並回讀（run 結束後由 main 還原）
  const st0 = await cmd('r1-status', {}, 20_000, 0);
  if (st0?.data?.ok !== true) return fail(`r1-status 失敗：${JSON.stringify(st0?.data)}`);
  if (testModeInfo.original === undefined) testModeInfo.original = st0.data.data?.testMode === true;
  const tm = await cmd('r1-test-mode', { value: 'on' }, 20_000, deviceMsSince());
  const st1 = await cmd('r1-status', {}, 20_000, deviceMsSince());
  testModeInfo.set = tm?.data?.ok === true;
  testModeInfo.readBack = st1?.data?.data?.testMode === true;
  if (!testModeInfo.set || !testModeInfo.readBack) return fail(`測試模式開啟或回讀失敗：${JSON.stringify(tm?.data)} ${JSON.stringify(st1?.data?.data?.testMode)}`);
  const r1 = await cmd('reset', {}, 20_000, 0);
  if (r1?.data?.ok !== true) return fail(`reset 失敗：${JSON.stringify(r1?.data)}`);
  const deviceNow = () => Number(shell('date +%s%3N').trim());
  const pair = await cmd('pair', {}, 40_000, deviceNow() - 1000);
  if (pair?.data?.data?.step !== 'CONFIRM_PAIRING') return fail(`pair 未到 CONFIRM_PAIRING：${JSON.stringify(pair?.data)}`);

  // 領養：記裝置時間，之後以 logcat epoch 計算外部口徑
  const getPid = () => parsePid(shell(`pidof ${PACKAGE}`, { allowFail: true }));
  res.pidBefore = getPid();
  const tracker = MEM ? createMemTracker() : null;
  let lastMem = 0;
  const sampleMem = () => {
    lastMem = Date.now();
    tracker.add(parseMeminfo(shell(`dumpsys meminfo ${PACKAGE}`, { allowFail: true })), lastMem);
  };
  if (tracker) sampleMem(); // 載入前基準點
  const adoptSent = deviceNow();
  const adoptHost0 = Date.now();
  sendDeepLink('adopt', { name: '量測貓' });

  // 載入期間每 ~5s 探測一次 deep link（read）回應；同時等 STAGE_TIMING
  const probes = [];
  let stageEv = null;
  let lastProbe = 0;
  const deadline = Date.now() + TIMEOUT_S * 1000;
  while (Date.now() < deadline && !stageEv) {
    const evs = readEvents();
    stageEv = evs.find((e) => e.event === 'STAGE_TIMING' && e.t >= adoptSent && e.data?.outcome === 'ready') ?? null;
    if (stageEv) break;
    if (tracker && Date.now() - lastMem >= MEM_INTERVAL_MS) sampleMem();
    if (Date.now() - lastProbe >= 5000) {
      lastProbe = Date.now();
      const ps = deviceNow();
      sendDeepLink('read');
      probes.push({ sentDeviceMs: ps, hostAt: Date.now() - adoptHost0 });
    }
    await sleep(1500);
  }
  res.pidAfter = getPid();
  res.pidStable = pidStable(res.pidBefore, res.pidAfter);
  if (tracker) {
    sampleMem(); // 載入結束點
    res.memory = tracker.summary(MEM_INTERVAL_MS);
  }
  res.oom = hasOom(adb(['logcat', '-d'], { allowFail: true, timeoutMs: 120_000 }));
  if (!stageEv) return fail(`${TIMEOUT_S}s 內沒有 STAGE_TIMING ready（pidStable=${res.pidStable} oom=${res.oom}）`);

  const evs = readEvents();
  const adoptRecv = evs.find((e) => e.event === 'DEEPLINK' && e.data?.cmd === 'adopt' && e.t >= adoptSent - 1000);
  const adoptResult = evs.find((e) => e.event === 'DEEPLINK_RESULT' && e.data?.cmd === 'adopt' && e.t >= adoptSent - 1000);
  // 探測回應：每個 probe 後第一個 read 結果
  const readResults = evs.filter((e) => e.event === 'DEEPLINK_RESULT' && e.data?.cmd === 'read');
  res.probes = probes.map((p) => {
    const rr = readResults.find((e) => e.t >= p.sentDeviceMs);
    return { atHostMs: p.hostAt, respondedAfterMs: rr ? rr.t - p.sentDeviceMs : null };
  });
  res.stageTiming = stageEv.data;
  res.adoptReceivedDeviceMs = adoptRecv?.t ?? null;
  res.adoptResultDeviceMs = adoptResult?.t ?? null;
  res.adoptSendToReceiveMs = adoptRecv ? adoptRecv.t - adoptSent : null;
  res.adoptReceivedToStageTimingLogMs = adoptRecv ? stageEv.t - adoptRecv.t : null;
  res.transitionMs = adoptRecv ? Math.round((stageEv.t - adoptRecv.t - stageEv.data.stageReadyAfterAdoptMs) * 100) / 100 : null;
  res.hostAdoptToStageLogMs = stageEv.t - adoptSent;

  // PIT-015：Registering IMAGE asset 數量
  const fullLog = adb(['logcat', '-d'], { allowFail: true, timeoutMs: 120_000 });
  res.registeringImageAssetCount = (fullLog.match(/Registering IMAGE asset/g) ?? []).length;
  res.imageAssetOk = res.registeringImageAssetCount === EXPECTED_IMAGE_SLOTS;
  res.fatal = /FATAL EXCEPTION|ANR in /.test(fullLog);
  const finalRead = await cmd('read', {}, 20_000, deviceNow() - 500);
  res.finalRead = finalRead?.data?.data ? { coreAnimIndex: finalRead.data.data.coreAnimIndex, isSleeping: finalRead.data.data.isSleeping } : null;
  res.adoptOk = adoptResult?.data?.ok === true;
  res.finalReadOk = finalRead?.data?.ok === true && res.finalRead !== null;
  res.status = res.imageAssetOk && !res.fatal && res.adoptOk && res.finalReadOk && res.pidStable && !res.oom ? 'OK' : 'FAIL';
  if (res.status !== 'OK') {
    res.failure = `imageAssetOk=${res.imageAssetOk}(count=${res.registeringImageAssetCount}) fatal=${res.fatal} adoptOk=${res.adoptOk} finalReadOk=${res.finalReadOk} pidStable=${res.pidStable}(${res.pidBefore}->${res.pidAfter}) oom=${res.oom}`;
  }
  return res;
}

async function main() {
  const model = detectDevice();
  if (VARIANT === 'debug') {
    if (!(await metroUp())) throw new Prereq(`debug 版需要 Metro（port ${METRO_PORT}）已執行`);
    adb(['reverse', `tcp:${METRO_PORT}`, `tcp:${METRO_PORT}`]);
  }
  if (!flag('skip-install')) {
    if (!existsSync(APK)) throw new Prereq(`找不到 APK：${APK}`);
    const o = adb(['install', '-r', '-d', APK], { timeoutMs: 300_000 });
    if (!/Success/.test(o)) throw new Prereq(`安裝失敗：${o}`);
  }
  const pkg = shell(`dumpsys package ${PACKAGE}`, { allowFail: true });
  const versionName = /versionName=(\S+)/.exec(pkg)?.[1] ?? 'UNKNOWN';
  const versionCode = /versionCode=(\d+)/.exec(pkg)?.[1] ?? 'UNKNOWN';
  const debuggable = /pkgFlags=\[[^\]]*DEBUGGABLE/.test(pkg);
  // measure 繼承 release（非 debuggable），但帶 deep link intent-filter；正式 release 無入口，不可用於量測。
  if ((VARIANT === 'debug') !== debuggable) throw new Prereq(`已安裝 App debuggable=${debuggable} 與 --variant ${VARIANT} 不符`);
  mkdirSync(OUT, { recursive: true });
  const meta = { variant: VARIANT, model, serial: SERIAL, versionName, versionCode, debuggable, mem: MEM, memIntervalMs: MEM ? MEM_INTERVAL_MS : null, startedAt: new Date().toISOString() };
  console.log(JSON.stringify(meta));
  const runs = [];
  for (let n = 1; n <= RUNS; n++) {
    const r = await runOnce(n);
    runs.push(r);
    writeFileSync(join(OUT, `run-${n}.json`), JSON.stringify(r, null, 2));
    console.log(`run ${n}: ${r.status} total=${r.stageTiming?.stageReadyAfterAdoptMs ?? '-'}ms maxLag=${r.stageTiming?.eventLoop?.maxLagMs ?? '-'} images=${r.registeringImageAssetCount ?? '-'} pid=${r.pidBefore ?? '-'}->${r.pidAfter ?? '-'} oom=${r.oom ?? '-'}${r.memory ? ` peakPssKb=${r.memory.peak.totalPssKb ?? '-'}` : ''} ${r.failure ?? ''}`);
  }
  // 還原測試模式並回讀
  if (testModeInfo.original !== undefined) {
    const rv = await cmd('r1-test-mode', { value: testModeInfo.original ? 'on' : 'off' }, 20_000, deviceMsSince());
    const rs = await cmd('r1-status', {}, 20_000, deviceMsSince());
    testModeInfo.restored = rv?.data?.ok === true && (rs?.data?.data?.testMode === true) === testModeInfo.original;
    if (!testModeInfo.restored) runs.push({ run: 'restore', status: 'FAIL', failure: '測試模式還原或回讀失敗' });
  }
  meta.testMode = testModeInfo;
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ meta, runs }, null, 2));
  console.log(`輸出：${OUT}`);
  process.exit(runs.every((r) => r.status === 'OK') ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(e instanceof Prereq ? 2 : 1);
});
