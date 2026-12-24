/**
 * #325 PR-2c 批 6：守門 overlay-kotlin-no-l1（懸浮窗 Kotlin 不得含 L1 行為決策）。
 * 開發自測，不等於獨立 QA 驗收。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkOverlayKotlinNoL1,
  KOTLIN_OVERLAY_DIR,
  scanKotlinOverlayL1Source,
} from '../../scripts/check-shinuan-integrity.mjs';

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

function fixture(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'l1-guard-'));
  dirs.push(root);
  for (const [rel, text] of Object.entries(files)) {
    const full = join(root, KOTLIN_OVERLAY_DIR, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

const PLANTED: ReadonlyArray<readonly [string, string]> = [
  ['builtin-random', 'import kotlin.random.Random'],
  ['builtin-random', 'val r = java.util.Random()'],
  ['builtin-random', 'val x = Math.random()'],
  ['builtin-random', 'val n = (3..5).random()'],
  ['nap-counter', 'if (++actionCount >= sleepAfter) nap()'],
  ['sleep-transition', 'enum class S { DROWSY, SLEEP, WAKING }'],
  ['sleep-transition', 'var sideSleep = false'],
  ['loaf-sampling', 'private fun enterRest() {}'],
  ['poke-window-cooldown', 'private val pokeTimes = ArrayDeque<Long>()'],
  ['poke-window-cooldown', 'var hissCooldownMs = 0'],
  ['pet-and-double-tap', 'if (now - lastHeadTap < 800) state = BELLY_ROLL'],
  ['idle-weights', 'private fun chooseNextAction() {}'],
  ['dwell-timer', 'var stateTimer = 0f'],
  // 拆層前引擎用過的 L1 常數名
  ...(
    [
      ['sleep-transition', ['DROWSY_SEC', 'WAKING_EYELID_SEC', 'YAWN_SEC', 'SIDE_SLEEP_CHANCE', 'SLEEP_START_HOUR']],
      ['loaf-sampling', ['LOAF_CHANCE', 'LOAF_YAWN_CHANCE', 'LOAF_YAWN_INTERVAL_SEC']],
      ['poke-window-cooldown', ['POKE_WINDOW_SEC', 'POKE_WINDOW_MS', 'POKE_TRIGGER_MIN_EXCLUSIVE', 'HISS_COOLDOWN_SEC', 'HISS_DURATION_SEC']],
      ['pet-and-double-tap', ['PET_DURATION_SEC', 'DOUBLE_TAP_WINDOW_SEC', 'BELLY_ROLL']],
      ['dwell-timer', ['PLAY_POSE_SEC']],
    ] as const
  ).flatMap(([rule, names]) => names.map((n) => [rule, `const val ${n} = 1f`] as const)),
];

describe('overlay-kotlin-no-l1', () => {
  it('現行原始碼通過', () => {
    const r = checkOverlayKotlinNoL1(resolve(import.meta.dirname, '../..'));
    expect(r.details).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it.each(PLANTED)('植入 %s 即失敗：%s', (rule, line) => {
    const r = checkOverlayKotlinNoL1(fixture({ 'bridge/Planted.kt': `package x\n${line}\n` }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain(`bridge/Planted.kt:2 [${rule}]`);
  });

  it('注入亂數、物理種子與睡眠旗標不誤擋', () => {
    const src = [
      'private val random: () -> Double,',
      'val n = random()',
      'val rng = createSeededMotionRandom("overlay:L2:0")',
      'val isSleeping: Boolean',
      'setNum("petTilt", tilt) // slot_pose_belly_roll',
      'enum class BridgeMotionIntent { HOLD, WALK, RUN, JUMP_TO }',
    ].join('\n');
    expect(scanKotlinOverlayL1Source(src)).toEqual([]);
  });

  it('motion 子目錄由專用檢查負責，不重複掃描', () => {
    expect(checkOverlayKotlinNoL1(fixture({ 'motion/A.kt': 'var cooldown = 0\n' })).ok).toBe(true);
  });

  it('目錄缺失即失敗', () => {
    const root = mkdtempSync(join(tmpdir(), 'l1-guard-'));
    dirs.push(root);
    const r = checkOverlayKotlinNoL1(root);
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('not found');
  });
});
