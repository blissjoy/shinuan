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
