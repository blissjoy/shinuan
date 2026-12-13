#!/usr/bin/env node
/**
 * SHINUAN-VS-ANDROID-01（Issue #125）Stage 3：Samsung S21（SM_G9980）可重複實機驗收腳本。
 *
 * 純 Node（無第三方套件）；以 child_process 呼叫 adb 與 ffmpeg，透過 `shinuanvslice://c` deep link 驅動 App，
 * 由 Logcat `[ShinuanVS] DEEPLINK_RESULT` 讀回結果。
 *
 * 用法（細節見 README.md）：
 *   node apps/android-vertical-slice/scripts/verify-s21.mjs [--runs 5] [--out <基底目錄>] [--apk <路徑>] [--skip-install] [--metro-port 8081] [--stress-reads N]
 *   --stress-reads N：adopt 後立即連送 N 次 read（慢載入／密集輪詢壓力，Issue #186）；每輪自動記錄 read／STAGE_TIMING 行最大長度。
 *
 * 判定原則（PO D1）：動作切換以「讀回 coreAnimIndex／isSleeping 值」必過；錄影／截圖僅作目視佐證，不設像素差門檻（PIT-006）。
 * 防踩雷：PIT-001/002 判定區依截圖尺寸換算並 fail-fast；PIT-004 暫鎖直向並讀回、結束（含例外）還原；
 * PIT-005 錄影用 screenrecord＋ffmpeg；PIT-009 前後 PID 比對；PIT-010 動態偵測裝置、不呼叫 adb kill-server；
 * PIT-011 每輪唯一新輸出目錄、切影格前清空並比對產生數與讀取數。
 *
 * 結束碼：0＝全部通過；1＝至少一輪 FAIL；2＝前置條件不符（無裝置／型號不符／Metro 未啟動／缺 ffmpeg 等）。
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidRiveLive } from './live-bound.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(HERE, '..');
const PACKAGE = 'com.shinuan.vslice';
const EXPECTED_MODEL = 'SM_G9980';
const LOG_MARK = '[ShinuanVS] DEEPLINK_RESULT ';

// ---------- 參數 ----------
function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`--${name} 缺少值`);
  return v;
}
const flag = (name) => process.argv.includes(`--${name}`);
const RUNS = Number(arg('runs', '1'));
const METRO_PORT = Number(arg('metro-port', '8081'));
const APK = resolve(arg('apk', join(APP_DIR, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')));
const BASE_OUT = resolve(arg('out', join(APP_DIR, 'build', 'verify-s21', stamp())));
const STRESS_READS = Number(arg('stress-reads', '0'));
if (!Number.isInteger(STRESS_READS) || STRESS_READS < 0) throw new Error('--stress-reads 必須是 ≥ 0 的整數');
if (!Number.isInteger(RUNS) || RUNS < 1) throw new Error('--runs 必須是 ≥ 1 的整數');

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Fail extends Error {}
class Prereq extends Error {}

// ---------- adb ----------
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
function adb(args, { timeoutMs = 60_000, allowFail = false, buffer = false } = {}) {
  const full = SERIAL ? ['-s', SERIAL, ...args] : args;
  try {
    return execFileSync(adbBin(), full, { encoding: buffer ? 'buffer' : 'utf8', timeout: timeoutMs, maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (allowFail) return buffer ? Buffer.alloc(0) : String(e.stdout ?? '');
    throw new Error(`adb ${full.join(' ')} 失敗：${String(e.stderr || e.stdout || e.message).slice(0, 300)}`);
  }
}
const shell = (cmd, opts) => adb(['shell', cmd], opts);

/** 動態偵測 S21：`adb devices -l` 須恰有一台 state=device 且 model:SM_G9980（不寫死序號）。 */
function detectDevice() {
  const out = adb(['devices', '-l']);
  const rows = out
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [serial, state] = l.split(/\s+/);
      return { serial, state, model: /model:(\S+)/.exec(l)?.[1] ?? null, line: l };
    });
  const ok = rows.filter((r) => r.state === 'device' && r.model === EXPECTED_MODEL);
  if (ok.length !== 1) throw new Prereq(`須恰有 1 台 ${EXPECTED_MODEL}（state=device），偵測到：${JSON.stringify(rows.map((r) => r.line))}`);
  return ok[0];
}

// ---------- 旋轉鎖定（PIT-004） ----------
function rotationSetting(key) {
  const v = shell(`settings get system ${key}`, { allowFail: true }).trim();
  return v === '' || v === 'null' ? null : v;
}
const readRotation = () => ({ accelerometerRotation: rotationSetting('accelerometer_rotation'), userRotation: rotationSetting('user_rotation') });

async function lockPortrait() {
  const rec = { original: readRotation(), lockedReadBack: null, restored: null, restoredMatchesOriginal: null };
  shell('settings put system accelerometer_rotation 0');
  shell('settings put system user_rotation 0');
  await sleep(2500);
  rec.lockedReadBack = readRotation();
  if (rec.lockedReadBack.accelerometerRotation !== '0' || rec.lockedReadBack.userRotation !== '0') {
    await restoreRotation(rec);
    const e = new Fail(`暫鎖直向後讀回非 0/0：${JSON.stringify(rec.lockedReadBack)}`);
    e.rotation = rec;
    throw e;
  }
  return rec;
}
async function restoreRotation(rec) {
  const put = (key, v) => shell(v === null ? `settings delete system ${key}` : `settings put system ${key} ${v}`, { allowFail: true });
  put('user_rotation', rec.original.userRotation);
  put('accelerometer_rotation', rec.original.accelerometerRotation);
  await sleep(1500);
  rec.restored = readRotation();
  rec.restoredMatchesOriginal = rec.restored.accelerometerRotation === rec.original.accelerometerRotation && rec.restored.userRotation === rec.original.userRotation;
}

// ---------- 小工具 ----------
function metroRunning() {
  return new Promise((res) => {
    const req = httpGet({ host: '127.0.0.1', port: METRO_PORT, path: '/status', timeout: 3000 }, (r) => {
      let b = '';
      r.on('data', (c) => (b += c));
      r.on('end', () => res(b.includes('packager-status:running')));
    });
    req.on('error', () => res(false));
    req.on('timeout', () => {
      req.destroy();
      res(false);
    });
  });
}
function pidOf() {
  const n = Number(shell(`pidof ${PACKAGE}`, { allowFail: true }).trim().split(/\s+/)[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function screenrecordPids() {
  return shell('pidof screenrecord', { allowFail: true })
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
}
function meminfo() {
  const raw = shell(`dumpsys meminfo ${PACKAGE}`, { allowFail: true });
  const num = (re) => {
    const m = re.exec(raw);
    return m ? Number(m[1]) : null;
  };
  return { totalPssKb: num(/TOTAL PSS:\s+(\d+)/) ?? num(/^\s*TOTAL\s+(\d+)/m), nativeHeapPssKb: num(/Native Heap:\s+(\d+)/), javaHeapPssKb: num(/Java Heap:\s+(\d+)/), graphicsPssKb: num(/Graphics:\s+(\d+)/) };
}
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) throw new Fail('screencap 輸出不是 PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function displayDensity() {
  const out = shell('wm density');
  const ov = /Override density:\s*(\d+)/.exec(out);
  const ph = /Physical density:\s*(\d+)/.exec(out);
  const dpi = Number((ov ?? ph)?.[1]);
  if (!dpi) throw new Fail(`無法讀取 wm density：${out.trim()}`);
  return dpi / 160;
}

const consumed = { n: 0 };
/** 略過目前 Logcat 已有的所有結果行（輪詢逾時遺留的晚到結果不得被後續指令誤取）。 */
function syncConsumed() {
  const log = adb(['logcat', '-d'], { allowFail: true });
  consumed.n = log.split(/\r?\n/).filter((l) => l.includes(LOG_MARK)).length;
}

/**
 * 掃描目前 Logcat（-d）中 `read` 結果行與 `STAGE_TIMING` 行，回報「完整一行含 logcat 前綴」的最大長度（字元數與 UTF-8 位元組）。
 * Issue #186：長度數據由腳本自動記錄，不得手算；僅記錄、不改變任何既有判定。
 */
function logLineStats() {
  const log = adb(['logcat', '-d'], { allowFail: true });
  const stat = { count: 0, maxChars: 0, maxBytes: 0 };
  const read = { ...stat };
  const timing = { ...stat };
  for (const line of log.split(/\r?\n/)) {
    let s = null;
    if (line.includes(LOG_MARK) && /DEEPLINK_RESULT\s+\{"cmd":"read"/.test(line)) s = read;
    else if (line.includes('[ShinuanVS] STAGE_TIMING ')) s = timing;
    if (!s) continue;
    s.count += 1;
    s.maxChars = Math.max(s.maxChars, line.length);
    s.maxBytes = Math.max(s.maxBytes, Buffer.byteLength(line, 'utf8'));
  }
  return { read, stageTiming: timing };
}

/** deep link 指令 → 等 Logcat 出現對應 DEEPLINK_RESULT。 */
async function cmd(name, params = {}, timeoutMs = 20_000) {
  const q = Object.entries({ cmd: name, ...params })
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  // 不在每個指令前清 Logcat（失敗時需要完整紀錄）；以已消化的結果行數往後取
  shell(`am start -a android.intent.action.VIEW -d 'shinuanvslice://c?${q}' ${PACKAGE}`);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const log = adb(['logcat', '-d'], { allowFail: true });
    const results = [];
    for (const line of log.split(/\r?\n/)) {
      const i = line.indexOf(LOG_MARK);
      if (i < 0) continue;
      const j = line.lastIndexOf('}');
      try {
        results.push(JSON.parse(line.slice(i + LOG_MARK.length, j + 1)));
      } catch {
        /* 半行，下一輪再讀 */
      }
    }
    for (let k = consumed.n; k < results.length; k++) {
      if (results[k].cmd === name) {
        consumed.n = k + 1;
        return { ...results[k], ms: Date.now() - t0 };
      }
    }
    await sleep(300);
  }
  throw new Fail(`指令 ${name} 在 ${timeoutMs}ms 內沒有 DEEPLINK_RESULT`);
}

// ---------- #212 R1 測試模式（每輪會產生多胎，須先開啟測試模式，結束時還原並讀回） ----------
/** 讀取 r1-status.testMode；回傳 true／false，失敗回 null。 */
async function readTestMode() {
  const r = await cmd('r1-status');
  return r.ok === true && typeof r.data?.testMode === 'boolean' ? r.data.testMode : null;
}
/** 開跑前：記錄原值、設為 on、讀回；回傳 { original, set, readBack }。 */
async function enableTestMode() {
  const original = await readTestMode();
  const set = await cmd('r1-test-mode', { value: 'on' });
  const readBack = await readTestMode();
  return { original, set: set.ok === true ? 'on' : `FAILED:${set.error ?? 'unknown'}`, readBack };
}
/** 結束時：還原為原值並讀回；原值為 null（讀不到）時不還原。 */
async function restoreTestMode(rec) {
  if (rec === null || rec.original === null) return { restoreTo: null, readBack: null, ok: false };
  const r = await cmd('r1-test-mode', { value: rec.original ? 'on' : 'off' });
  const readBack = await readTestMode();
  return { restoreTo: rec.original, readBack, ok: r.ok === true && readBack === rec.original };
}

// ---------- 單輪驗收 ----------
async function runOnce(n, outDir, env) {
  if (existsSync(outDir)) throw new Prereq(`輸出目錄已存在（PIT-011，每輪須唯一新目錄）：${outDir}`);
  mkdirSync(outDir, { recursive: true });
  const result = { run: n, startedAt: new Date().toISOString(), outDir, steps: [], metrics: {}, status: 'FAIL', failure: null };
  const step = (name, ok, detail) => {
    result.steps.push({ name, ok, detail, tMs: Date.now() - t0 });
    if (!ok) throw new Fail(`步驟「${name}」失敗：${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  };
  const t0 = Date.now();
  const shots = [];
  const shot = (label) => {
    const buf = adb(['exec-out', 'screencap', '-p'], { buffer: true });
    const size = pngSize(buf);
    const file = `shot-${String(shots.length + 1).padStart(2, '0')}-${label}.png`;
    writeFileSync(join(outDir, file), buf);
    shots.push({ file, label, ...size });
    if (size.h <= size.w) throw new Fail(`截圖方向非直向（${size.w}x${size.h}，PIT-004）`);
    return size;
  };
  let testModeRec = null;
  let recorder = null;
  // 輸出檔名含時間戳，使其可作為「本次錄影」的唯一識別（PIT-010：以 cmdline 確認 PID 歸屬）
  const remoteVideo = `/sdcard/vslice-run${n}-${Date.now()}.mp4`;
  try {
    // 冷啟動
    shell(`am force-stop ${PACKAGE}`);
    shell(`rm -f ${remoteVideo}`, { allowFail: true });
    adb(['logcat', '-G', '16M'], { allowFail: true });
    adb(['logcat', '-c'], { allowFail: true });
    consumed.n = 0;
    shell('input keyevent KEYCODE_WAKEUP', { allowFail: true });
    shell('wm dismiss-keyguard', { allowFail: true });
    // 錄影改在舞台載入完成後才開始（冷載入約 105s，會吃掉 screenrecord 的時限）
    let recStart = Date.now();
    const startOut = shell(`am start -W -n ${PACKAGE}/.MainActivity`);
    const totalTime = Number(/TotalTime:\s*(\d+)/.exec(startOut)?.[1] ?? NaN);
    const tStart = Date.now();
    await sleep(1500);
    const pidStart = pidOf();
    step('冷啟動', pidStart !== null && Number.isFinite(totalTime), { pidStart, amTotalTimeMs: totalTime });
    result.metrics.coldStartAmTotalTimeMs = totalTime;

    // 等 JS／App 就緒（debug 版向 Metro 取 bundle）
    let ready = null;
    const readyDeadline = Date.now() + 120_000;
    while (Date.now() < readyDeadline && !ready) {
      try {
        const r = await cmd('read', {}, 8000);
        if (r.ok) ready = r;
      } catch {
        await sleep(1000);
      }
    }
    await sleep(1000);
    syncConsumed();
    step('App 就緒（read 可回應）', ready !== null, ready ?? '120s 內 read 無回應');
    result.metrics.appReadyMs = Date.now() - tStart;

    // #212：每輪 reset→pair→litter→adopt 會超過每日 3 胎，先開啟測試模式（記錄原值、設定值、讀回值）
    testModeRec = await enableTestMode();
    result.testMode = { ...testModeRec };
    step('開啟測試模式（r1-test-mode on，讀回為 true）', testModeRec.readBack === true, testModeRec);

    // 流程：reset → 配對預覽 → 領養
    const reset1 = await cmd('reset');
    step('reset', reset1.ok === true, reset1);
    const pair = await cmd('pair');
    step('配對預覽（CONFIRM_PAIRING）', pair.ok === true && pair.data?.step === 'CONFIRM_PAIRING', pair);
    await sleep(800);
    shot('pairing-preview');
    // D21／AC-7：停在小貓卡牌畫面，輪詢 read.compose.cardsDone ≥ litter 小貓數（卡牌圖已合成寫檔），逾時判 FAIL，再截 kitten-card
    const litter = await cmd('litter', {}, 40_000);
    step('小貓卡牌畫面（LITTER_RESULT）', litter.ok === true && litter.data?.step === 'LITTER_RESULT' && Number(litter.data?.kittens) > 0, litter);
    const cardsExpected = Number(litter.data.kittens);
    const tCard = Date.now();
    let cardsDone = 0;
    let cardsShown = 0;
    // #194（PIT-018）：cardsDone 只代表寫檔完成；截圖前改以 compose.cardsShown（卡牌 Image 真正 onLoad 的不同小貓數）≥ 小貓數為判定，逾時 60s 判 FAIL
    while (Date.now() - tCard < 60_000 && (cardsDone < cardsExpected || cardsShown < cardsExpected)) {
      const r = await cmd('read', {}, 8000).catch(() => null);
      cardsDone = Number(r?.data?.compose?.cardsDone ?? 0);
      cardsShown = Number(r?.data?.compose?.cardsShown ?? 0);
      if (cardsDone < cardsExpected || cardsShown < cardsExpected) await sleep(500);
    }
    step('卡牌圖已顯示（cardsShown ≥ 小貓數，60s 內）', cardsDone >= cardsExpected && cardsShown >= cardsExpected, { cardsDone, cardsShown, cardsExpected });
    shot('kitten-card');
    result.metrics.kittenCardReadyMs = Date.now() - tCard;
    const adopt = await cmd('adopt', { name: '驗收貓' }, 40_000);
    step('生一胎→看小貓→命名領養（ADOPTED）', adopt.ok === true && adopt.data?.step === 'ADOPTED', adopt);
    // 慢載入／密集輪詢壓力（Issue #186）：adopt 後立即不等回應連送 N 次 read，使舞台載入期間 deepLinks 紀錄大量累積
    if (STRESS_READS > 0) {
      for (let k = 0; k < STRESS_READS; k++) shell(`am start -a android.intent.action.VIEW -d 'shinuanvslice://c?cmd=read' ${PACKAGE}`, { allowFail: true });
      result.metrics.stressReadsSent = STRESS_READS;
    }

    // 等 Rive 舞台載入（coreAnimIndex／isSleeping 可讀回）
    const t1 = Date.now();
    let stage = null;
    while (Date.now() - t1 < 300_000) {
      // 壓力模式：略過壓力 read 累積的積壓結果行，否則輪詢每次只消化一筆積壓、拖過 300s 逾時（腳本壓測手法問題，非產品）
      if (STRESS_READS > 0) syncConsumed();
      const r = await cmd('read', {}, 8000).catch(() => null);
      if (r?.ok && r.data?.coreAnimIndex === 0 && r.data?.isSleeping === false) {
        stage = r;
        break;
      }
      await sleep(1000);
    }
    await sleep(1000);
    syncConsumed();
    step('Home 舞台載入（讀回 coreAnimIndex=0、isSleeping=false）', stage !== null, stage ?? '300s 內舞台未就緒');
    result.metrics.stageReadyAfterAdoptMs = Date.now() - t1;
    recorder = spawn(adbBin(), ['-s', SERIAL, 'shell', 'screenrecord', '--time-limit', '170', remoteVideo], { stdio: 'ignore' });
    recStart = Date.now();
    await sleep(1500);
    // 只記錄「cmdline 含本次專屬輸出檔路徑」的 screenrecord PID（PIT-009／010）；確認不了就不記，結束時不送任何訊號
    recorder.devicePids = screenrecordPids().filter((p) =>
      shell(`cat /proc/${p}/cmdline`, { allowFail: true }).replace(/\0/g, ' ').includes(remoteVideo),
    );

    // 判定區（PIT-001／002）：舞台矩形（dp）→ 截圖像素，超界／面積 0 → FAIL
    const rect = await cmd('rect');
    const size = shot('home-idle');
    const density = displayDensity();
    const r = rect.data;
    const px = rect.ok ? { x: Math.round(r.x * density), y: Math.round(r.y * density), w: Math.round(r.width * density), h: Math.round(r.height * density) } : null;
    const inBounds = px && px.w > 0 && px.h > 0 && px.x >= 0 && px.y >= 0 && px.x + px.w <= size.w && px.y + px.h <= size.h;
    result.environment = { screenshot: size, orientation: size.h > size.w ? 'portrait' : 'landscape', density, stageRectDp: r ?? null, stageRectPx: px };
    step('舞台判定區在截圖範圍內（PIT-001/002）', Boolean(inBounds), { stageRectPx: px, screenshot: size, density });

    const expect = (name, got, want) => {
      const ok = Object.entries(want).every(([k, v]) => {
        const val = k.startsWith('stage.') ? got.data?.stage?.[k.slice(6)] : got.data?.[k];
        return val === v;
      });
      step(name, got.ok === true && ok, { want, got: got.data ?? got.error });
    };

    // 摸頭 pet=5
    expect('摸頭 pet（coreAnimIndex=5，Rive 讀回 5）', await cmd('home-pet'), { coreAnimIndex: 5, 'stage.coreAnimIndex': 5, 'stage.eyelidExprIndex': 1, 'stage.mouthExprIndex': 0 });
    shot('pet');
    await sleep(2300);
    const afterPet = await cmd('read');
    step('摸頭結束回 idle（讀回 0）', afterPet.ok && afterPet.data.coreAnimIndex === 0, afterPet.data);
    // 餵食 eat=4
    expect('餵食 eat（coreAnimIndex=4，Rive 讀回 4）', await cmd('home-eat'), { coreAnimIndex: 4, 'stage.coreAnimIndex': 4, 'stage.eyelidExprIndex': 0, 'stage.mouthExprIndex': 2 });
    shot('eat');
    await sleep(2800);
    const afterEat = await cmd('read');
    step('餵食結束回 idle（讀回 0）', afterEat.ok && afterEat.data.coreAnimIndex === 0, afterEat.data);
    // 睡眠 sleep=3、isSleeping=true
    expect('睡眠 sleep（3／isSleeping=true，Rive 讀回一致）', await cmd('home-sleep'), { coreAnimIndex: 3, isSleeping: true, 'stage.coreAnimIndex': 3, 'stage.isSleeping': true, 'stage.eyelidExprIndex': 2, 'stage.mouthExprIndex': 0 });
    await sleep(800);
    shot('sleep');
    // 醒來 idle=0、isSleeping=false
    expect('醒來 wake（0／isSleeping=false，Rive 讀回一致）', await cmd('home-wake'), { coreAnimIndex: 0, isSleeping: false, 'stage.coreAnimIndex': 0, 'stage.isSleeping': false, 'stage.eyelidExprIndex': 0, 'stage.mouthExprIndex': 0 });
    await sleep(800);
    shot('wake');
    // 喝水：純文字回饋、維持 idle=0（D1 選項 1）
    const water = await cmd('home-water');
    expect('喝水 water（維持 idle=0，Rive 讀回 0）', water, { coreAnimIndex: 0, 'stage.coreAnimIndex': 0 });
    step('喝水有文字回饋', typeof water.data?.feedback === 'string' && water.data.feedback.length > 0, water.data);
    shot('water');

    // 指標：記憶體、compositor 耗時、Rive 實例數
    const final = await cmd('read');
    result.metrics.meminfo = meminfo();
    result.metrics.compose = final.data?.compose ?? null;
    result.metrics.riveInstances = final.data?.riveInstances ?? null;
    const liveFinal = final.data?.riveInstances?.live;
    step('Rive 實例數 0 <= live <= 1 且為整數（AC-4 單實例上限）', final.ok && isValidRiveLive(liveFinal), final.data?.riveInstances);
    step('compositor 耗時已回報', final.ok && final.data?.compose?.count > 0 && final.data.compose.last?.composeMs > 0, final.data?.compose);

    // 重置
    const reset2 = await cmd('reset');
    await sleep(1500);
    const afterReset = await cmd('read');
    step('重置後回到初始（舞台已卸載）', reset2.ok && afterReset.ok && afterReset.data.coreAnimIndex === null && afterReset.data.riveInstances?.live === 0, afterReset.data);

    // PID 前後比對（PIT-009）
    const pidEnd = pidOf();
    step('PID 前後一致（PIT-009）', pidEnd !== null && pidEnd === pidStart, { pidStart, pidEnd });
    result.metrics.pidStart = pidStart;
    result.metrics.pidEnd = pidEnd;
    result.recordingStartedMsBeforeRun = Date.now() - recStart;
    result.status = 'PASS';
  } catch (e) {
    result.failure = String(e.message ?? e);
    result.status = 'FAIL';
    if (e instanceof Fail || e instanceof Prereq) {
      // 例外也留 logcat 佐證（PIT-009）
      try {
        writeFileSync(join(outDir, 'logcat-on-failure.txt'), adb(['logcat', '-d'], { allowFail: true }).split(/\r?\n/).filter((l) => /ShinuanVS|ReactNativeJS|AndroidRuntime|FATAL|DEBUG|libc|Rive|rive|vslice/.test(l)).join('\n'));
      } catch {
        /* ignore */
      }
    }
  } finally {
    // #212：還原測試模式原值並讀回（失敗只記錄於 result.json，不改變本輪其他判定，但會標示）
    try {
      const restored = await restoreTestMode(testModeRec);
      result.testMode = { ...(testModeRec ?? {}), restored };
      if (testModeRec !== null && !restored.ok) result.failure = result.failure ?? '測試模式未能還原為原值（見 result.json testMode.restored）';
      if (testModeRec !== null && !restored.ok) result.status = 'FAIL';
    } catch (e) {
      result.testMode = { ...(testModeRec ?? {}), restored: { ok: false, error: String(e.message ?? e) } };
    }
    // 結束錄影並抽影格（PIT-005／PIT-011）
    result.screenshots = shots;
    result.recording = await finishRecording(recorder, remoteVideo, outDir, env.ffmpeg);
    // 錄影／抽格是必要證據（PIT-005）：失敗即整輪 FAIL，不得回報 PASS
    if (!result.recording.ok) {
      const why = `錄影／抽格失敗：${result.recording.error ?? '未知原因'}`;
      result.failure = result.failure ? `${result.failure}；${why}` : why;
      result.status = 'FAIL';
    }
    try {
      result.metrics.logLineMax = logLineStats();
      process.stdout.write(`[verify-s21] logcat 行最大長度 read=${result.metrics.logLineMax.read.maxChars} 字元／${result.metrics.logLineMax.read.maxBytes} B（${result.metrics.logLineMax.read.count} 行）；STAGE_TIMING=${result.metrics.logLineMax.stageTiming.maxChars} 字元／${result.metrics.logLineMax.stageTiming.maxBytes} B（${result.metrics.logLineMax.stageTiming.count} 行）\n`);
    } catch (e) {
      result.metrics.logLineMax = { error: String(e.message ?? e) };
    }
    result.finishedAt = new Date().toISOString();
    result.durationMs = Date.now() - t0;
    writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  }
  return result;
}

async function finishRecording(recorder, remoteVideo, outDir, ffmpeg) {
  const rec = { file: null, frames: null, framesReportedByFfmpeg: null, ok: false, error: null };
  try {
    // 只對本腳本啟動的 screenrecord PID 送 SIGINT；找不到 PID 就不終止任何程序（靠 --time-limit 自然結束）
    // 送訊號當下才在裝置端同一道 shell 內重新比對 /proc/<pid>/cmdline 仍含本次專屬輸出檔；
    // 比對失敗（PID 已結束或被重用）或讀不到 cmdline 就不送訊號（PIT-010，Codex R3 B1）
    const pids = (recorder?.devicePids ?? []).filter((p) => Number.isInteger(p) && p > 0);
    if (pids.length > 0) {
      shell(
        `for p in ${pids.join(' ')}; do if tr '\\000' ' ' < /proc/$p/cmdline 2>/dev/null | grep -qF -- '${remoteVideo}'; then kill -2 $p; fi; done`,
        { allowFail: true },
      );
    }
    if (recorder) await Promise.race([new Promise((r) => recorder.once('exit', r)), sleep(10_000)]);
    await sleep(1500);
    const local = join(outDir, 'run.mp4');
    adb(['pull', remoteVideo, local], { timeoutMs: 120_000 });
    shell(`rm -f ${remoteVideo}`, { allowFail: true });
    rec.file = 'run.mp4';
    const frameDir = join(outDir, 'frames');
    if (existsSync(frameDir)) rmSync(frameDir, { recursive: true, force: true }); // 切影格前清空（PIT-011）
    mkdirSync(frameDir, { recursive: true });
    const err = execFileSync(ffmpeg, ['-hide_banner', '-y', '-i', local, '-vf', 'fps=2,scale=360:-1', join(frameDir, '%04d.png')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString();
    void err;
    rec.frames = readdirSync(frameDir).filter((f) => f.endsWith('.png')).length;
    rec.ok = rec.frames > 0;
    if (!rec.ok) rec.error = '影格數為 0';
  } catch (e) {
    // ffmpeg 把進度寫在 stderr；execFileSync 成功時 stderr 不回傳，故這裡只有真失敗才進來
    rec.error = String(e.stderr ?? e.message ?? e).slice(0, 300);
    try {
      rec.frames = readdirSync(join(outDir, 'frames')).length;
    } catch {
      /* ignore */
    }
  }
  return rec;
}

// ---------- 主程式 ----------
async function main() {
  const env = { ffmpeg: process.env.FFMPEG ?? 'ffmpeg' };
  try {
    execFileSync(env.ffmpeg, ['-version'], { stdio: 'ignore' });
  } catch {
    throw new Prereq('找不到 ffmpeg（電腦端前置需求，PIT-005）；可用環境變數 FFMPEG 指定路徑');
  }
  if (!existsSync(APK) && !flag('skip-install')) throw new Prereq(`找不到 debug APK：${APK}（先執行 build:debug，或加 --skip-install）`);
  const dev = detectDevice();
  SERIAL = dev.serial;
  if (!(await metroRunning())) throw new Prereq(`Metro 未在 127.0.0.1:${METRO_PORT} 執行（debug APK 需要 Metro；先啟動 react-native start）`);

  mkdirSync(BASE_OUT, { recursive: true });
  const session = { startedAt: new Date().toISOString(), device: { model: dev.model, serialRecorded: dev.serial }, apk: flag('skip-install') ? null : APK, runs: [], rotation: null, status: 'FAIL' };
  let rotation = null;
  let exitCode = 1;
  try {
    rotation = await lockPortrait();
    session.rotation = rotation;
    adb(['reverse', `tcp:${METRO_PORT}`, `tcp:${METRO_PORT}`]);
    if (!flag('skip-install')) adb(['install', '-r', APK], { timeoutMs: 180_000 });
    for (let i = 1; i <= RUNS; i++) {
      const outDir = join(BASE_OUT, `run-${String(i).padStart(2, '0')}`);
      process.stdout.write(`[verify-s21] 第 ${i}/${RUNS} 輪 → ${outDir}\n`);
      const r = await runOnce(i, outDir, env);
      r.rotation = rotation;
      writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2) + '\n');
      session.runs.push({ run: i, status: r.status, failure: r.failure, outDir, coldStartMs: r.metrics.coldStartAmTotalTimeMs ?? null, appReadyMs: r.metrics.appReadyMs ?? null, stageReadyAfterAdoptMs: r.metrics.stageReadyAfterAdoptMs ?? null, composeLastMs: r.metrics.compose?.last?.composeMs ?? null, totalPssKb: r.metrics.meminfo?.totalPssKb ?? null, pidStart: r.metrics.pidStart ?? null, pidEnd: r.metrics.pidEnd ?? null, stressReadsSent: r.metrics.stressReadsSent ?? 0, logLineMax: r.metrics.logLineMax ?? null });
      process.stdout.write(`[verify-s21] 第 ${i} 輪 ${r.status}${r.failure ? `：${r.failure}` : ''}\n`);
    }
    session.status = session.runs.every((x) => x.status === 'PASS') ? 'PASS' : 'FAIL';
    exitCode = session.status === 'PASS' ? 0 : 1;
  } catch (e) {
    session.error = String(e.message ?? e);
    if (e.rotation) session.rotation = e.rotation;
    exitCode = e instanceof Prereq ? 2 : 1;
    process.stderr.write(`[verify-s21] 中止：${session.error}\n`);
  } finally {
    if (rotation) {
      await restoreRotation(rotation);
      session.rotation = rotation;
      if (!rotation.restoredMatchesOriginal) {
        session.status = 'FAIL';
        exitCode = 1;
        session.error = (session.error ? `${session.error}；` : '') + '旋轉設定還原後讀回與原值不符';
      }
    }
    session.finishedAt = new Date().toISOString();
    writeFileSync(join(BASE_OUT, 'summary.json'), JSON.stringify(session, null, 2) + '\n');
    process.stdout.write(`[verify-s21] 總結 ${session.status}（${session.runs.filter((x) => x.status === 'PASS').length}/${session.runs.length} 輪通過）→ ${join(BASE_OUT, 'summary.json')}\n`);
  }
  process.exitCode = exitCode;
}

main().catch((e) => {
  process.stderr.write(`[verify-s21] 前置失敗：${e.message}\n`);
  process.exitCode = e instanceof Prereq ? 2 : 1;
});
