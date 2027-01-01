/**
 * #129 第 1 層：核心快轉。從選父母、領養開始，5 種玩家 × 3 種食性的貓各養 90 天，走手機與網頁共用的養貓流程與存檔。
 *
 * - 每次上線都丟掉整個流程，再由存檔重開；另跑一份 App 一直開著的對照，養成結果須相同。
 * - 只觀察，不改規則。檢查依 PRD §8.C.1、§8.C.3、§8.C.4 條文；積分與連續照顧在本檔另行計算，不呼叫產品的公式。
 * - `corepack pnpm e2e:core` 另輸出報告到 `test-results/_tmp/e2e-core/`（不進版控）。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { deriveFeedingTraits } from '../../packages/game-core/src/index';
import type { AdoptedPet } from '../../packages/adoption-flow/src/index';
import { CLOCK_ROLLBACK_MESSAGE, SAVE_FAILED_MESSAGE, type AdoptedGameState, type InteractionKind } from '../../packages/pet-session/src/index';
import { adoptThroughFlow, openPetApp, savedState, type AppClock, type PetApp } from '../support/pet-care-app';
import { ABSENT_DAYS, ABSENT_FROM_DAY, PLAYERS, PLAYER_NAMES, playerScript, type PlayerId, type PlayerVisit } from '../support/player-scripts';

const DAYS = 90;
const SEED = 'e2e-core-v1';
const TZ = 480;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 第 1 天台北 00:00；90 天跨過月底與年底。 */
const DAY1 = Date.UTC(2026, 10, 20) - TZ * MINUTE;
const ADOPT_AT = DAY1 + 7 * HOUR;
const TOLERANCE = 1e-9;

const LEVELS = ['low', 'normal', 'high'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_NAMES: Readonly<Record<Level, string>> = { low: '吃喝少', normal: '吃喝普通', high: '吃喝多' };

const cats = new Map<Level, AdoptedPet>();
/** 換不同胎，直到流程中出現食慾與愛喝水都符合的小貓。 */
function catOf(level: Level): AdoptedPet {
  const known = cats.get(level);
  if (known !== undefined) return known;
  for (let i = 0; i < 300; i += 1) {
    const cat = adoptThroughFlow({ wallMs: ADOPT_AT, timezoneOffsetMinutes: TZ }, `${SEED}-${i}`, '小橘', (kittens) =>
      kittens.findIndex(({ kitten }) => {
        const t = deriveFeedingTraits(kitten.genetics.seed);
        return t.appetite === level && t.thirst === level;
      }),
    );
    if (cat === null) continue;
    cats.set(level, cat);
    return cat;
  }
  throw new Error(`找不到食性 ${level} 的小貓`);
}

const timeOf = (v: PlayerVisit): number => DAY1 + (v.day - 1) * DAY + v.minute * MINUTE;
const localDay = (clock: AppClock): number => Math.floor((clock.wallMs + clock.timezoneOffsetMinutes * MINUTE) / DAY);

/** 逐欄比較，數字容許極小誤差；回傳第一個不同的欄位。 */
function firstDifference(a: unknown, b: unknown, path = ''): string | null {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOLERANCE ? null : `${path}：${a} ≠ ${b}`;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Object.is(a, b) ? null : `${path}：${String(a)} ≠ ${String(b)}`;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`);
    if (d !== null) return d;
  }
  return null;
}

/** 依 PRD §8.C.3 第 3、5 點與 §8.B 連戳冷卻另行計算的積分（劇本沒有照顧暫停）。 */
class Ledger {
  private day = Number.NEGATIVE_INFINITY;
  private paid = 0;
  private done = { fed: false, watered: false, interacted: false };
  private streak = 0;
  private completed = Number.NEGATIVE_INFINITY;
  private lastReward = Number.NEGATIVE_INFINITY;
  private pokes: number[] = [];
  private cooldownUntil = Number.NEGATIVE_INFINITY;

  /** 連戳紀錄與冷卻不寫入存檔：重開或存檔失敗倒回後從頭算。 */
  forgetPokes(): void {
    this.pokes = [];
    this.cooldownUntil = Number.NEGATIVE_INFINITY;
  }

  /** 10 秒內第 4 次戳起算 4 秒動畫＋15 秒冷卻；期間的戳不記錄。 */
  private poke(now: number): void {
    if (now < this.cooldownUntil) return;
    this.pokes = [...this.pokes.filter((t) => t >= now - 10_000), now];
    if (this.pokes.length > 3) {
      this.cooldownUntil = now + 19_000;
      this.pokes = [];
    }
  }

  apply(kind: InteractionKind, clock: AppClock): { readonly coins: number; readonly reward: number } {
    const today = localDay(clock);
    if (today !== this.day) {
      this.day = today;
      this.paid = 0;
      this.done = { fed: false, watered: false, interacted: false };
    }
    let coins = 0;
    if (kind === 'poke') this.poke(clock.wallMs);
    // 冷卻中的摸摸與陪玩無效，也不算照顧。
    if ((kind === 'pet' || kind === 'play') && clock.wallMs < this.cooldownUntil) return { coins: 0, reward: 0 };
    if (kind === 'eat') this.done.fed = true;
    else if (kind === 'water') this.done.watered = true;
    else if (kind === 'pet' || kind === 'play') {
      this.done.interacted = true;
      if (this.paid < 5) {
        this.paid += 1;
        coins = 5;
      }
    } else return { coins: 0, reward: 0 };
    let reward = 0;
    if (this.done.fed && this.done.watered && this.done.interacted && today > this.completed) {
      this.streak = today === this.completed + 1 ? this.streak + 1 : 1;
      this.completed = today;
      if (this.streak === 3) {
        this.streak = 0;
        if (clock.wallMs - this.lastReward >= 48 * HOUR) {
          reward = 60;
          this.lastReward = clock.wallMs;
        }
      }
    }
    return { coins, reward };
  }
}

interface Row {
  readonly at: string;
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
  readonly health: number;
  readonly coins: number;
}
interface Outcome {
  readonly rows: readonly Row[];
  /** 每次上線結束時的貓。 */
  readonly pets: readonly AdoptedGameState['pet'][];
  readonly rewards: number;
  readonly end: AdoptedGameState;
}

/** 不含 `basePersonality`：個性依最近 30 天的照顧改變（§3.2）。 */
const identityOf = ({ pet }: AdoptedGameState) => ({
  id: pet.id,
  name: pet.name,
  chip: pet.microchipId,
  genetics: pet.genetics,
  quirks: pet.quirks,
});

function checkState(s: AdoptedGameState, clock: AppClock, where: string): void {
  const { hunger, hydration, mood } = s.pet.needs;
  for (const [name, v, min] of [['飽食', hunger, 0], ['水分', hydration, 0], ['心情', mood, 0], ['健康', s.pet.health, 10]] as const) {
    expect(Number.isFinite(v) && v >= min && v <= 100, `${where} ${name}=${v}`).toBe(true);
  }
  for (const [name, v] of Object.entries(s.pet.basePersonality)) expect(v >= 0 && v <= 100, `${where} 個性 ${name}=${v}`).toBe(true);
  expect(Number.isInteger(s.pet.coins) && s.pet.coins >= 0, `${where} 積分=${s.pet.coins}`).toBe(true);
  expect(s.pet.lastSimulatedAt, `${where} 結算時間`).toBe(clock.wallMs);
}

/** 重開或跨日補算的積分：只可能是高健康度日結 25（§8.C.3 第 4 點）。 */
function checkCatchUp(before: AdoptedGameState, after: AdoptedGameState, crossedDay: boolean, where: string): void {
  const earned = crossedDay && after.pet.health >= 90 && after.pet.needs.mood >= 80 ? 25 : 0;
  expect(after.pet.coins - before.pet.coins, `${where} 補算積分`).toBe(earned);
}

async function play(player: PlayerId, level: Level, options: { readonly keepOpen?: boolean; readonly faults?: boolean } = {}): Promise<Outcome> {
  const { keepOpen = false, faults = false } = options;
  const cat = catOf(level);
  const store = new Map<string, string>();
  const clock: AppClock = { wallMs: ADOPT_AT, timezoneOffsetMinutes: TZ };
  let app: PetApp = await openPetApp(store, clock, cat);
  const identity = identityOf(app.state());
  const ledger = new Ledger();
  const rows: Row[] = [];
  const pets: AdoptedGameState['pet'][] = [];
  let rewards = 0;
  let lastReward = Number.NEGATIVE_INFINITY;
  let coinDay = { day: localDay(clock), earned: 0 };

  const visits: readonly PlayerVisit[] = [...playerScript(player, DAYS, SEED), { day: DAYS, minute: 24 * 60 - 1, actions: [], gapSeconds: 0 }];
  for (const visit of visits) {
    const where = `${PLAYER_NAMES[player]}／${LEVEL_NAMES[level]}／${SEED}／第 ${visit.day} 天 ${Math.floor(visit.minute / 60)}:${String(visit.minute % 60).padStart(2, '0')}`;
    const at = Math.max(timeOf(visit), clock.wallMs);
    if (keepOpen) {
      for (let t = clock.wallMs + 6 * HOUR; t < at; t += 6 * HOUR) {
        const before = app.state();
        const day = localDay(clock);
        clock.wallMs = t;
        await app.tick();
        checkState(app.state(), clock, `${where} 開著等待`);
        checkCatchUp(before, app.state(), localDay(clock) !== day, `${where} 開著等待`);
      }
    }
    const before = keepOpen ? app.state() : savedState(store);
    const day = localDay({ ...clock, wallMs: before.pet.lastSimulatedAt });
    clock.wallMs = at;
    if (keepOpen) await app.resume();
    else {
      app.leave();
      app = await openPetApp(store, clock);
      ledger.forgetPokes();
    }
    checkState(app.state(), clock, where);
    checkCatchUp(before, app.state(), localDay(clock) !== day, where);

    for (const [i, kind] of visit.actions.entries()) {
      const step = `${where} 第 ${i + 1} 個操作 ${kind}`;
      if (i > 0) clock.wallMs += visit.gapSeconds * 1000;
      const prev = app.state();
      const fault = faults ? visit.fault : undefined;
      if (fault !== undefined && 'saveFailsAt' in fault && fault.saveFailsAt === i) {
        app.failNextSave();
        ledger.forgetPokes();
        const text = JSON.stringify(savedState(store));
        expect(await app.interact(kind), step).toEqual({ ok: false, message: SAVE_FAILED_MESSAGE });
        expect(app.state(), `${step} 存檔失敗須還原`).toEqual(prev);
        expect(JSON.stringify(savedState(store)), step).toBe(text);
        continue;
      }
      if (fault !== undefined && 'killedAtLastAction' in fault && i === visit.actions.length - 1) {
        const saved = savedState(store);
        app.kill();
        await app.interact(kind);
        // 在存檔當下的時刻重開，沒有時間流逝，數值須與關閉前的存檔完全相同。
        const closedAt = clock.wallMs;
        clock.wallMs = saved.pet.lastSimulatedAt;
        app = await openPetApp(store, clock);
        ledger.forgetPokes();
        const { needs, health, coins } = saved.pet;
        expect(app.shown().needs, `${step} 重開後的畫面數值`).toEqual({ ...needs, health, coins });
        expect(firstDifference(saved, app.state()), `${step} 重開後須等於關閉前的存檔`).toBeNull();
        clock.wallMs = closedAt;
        break;
      }
      const result = await app.interact(kind);
      if (!result.ok) throw new Error(`${step} 失敗：${result.message}`);
      const now = app.state();
      checkState(now, clock, step);
      const reward = result.care?.reward ?? 0;
      const coins = now.pet.coins - prev.pet.coins - reward;
      const expected = ledger.apply(kind, clock);
      expect({ coins, reward }, `${step} 積分`).toEqual(expected);
      if (reward > 0) {
        expect(clock.wallMs - lastReward, `${step} 連續照顧獎勵間隔`).toBeGreaterThanOrEqual(48 * HOUR);
        lastReward = clock.wallMs;
        rewards += 1;
      }
      if (coinDay.day !== localDay(clock)) coinDay = { day: localDay(clock), earned: 0 };
      coinDay.earned += coins;
      expect(coinDay.earned, `${step} 每日互動積分`).toBeLessThanOrEqual(25);
    }

    const state = app.state();
    const { needs } = app.shown();
    expect(needs, `${where} 畫面數值`).toEqual({ ...state.pet.needs, health: state.pet.health, coins: state.pet.coins });
    expect(firstDifference(savedState(store), state), `${where} 存檔與畫面`).toBeNull();
    const saved = savedState(store);
    expect(identityOf(saved), `${where} 還是同一隻貓`).toEqual(identity);
    expect(app.notices, `${where} 錯誤提示`).toEqual([]);
    pets.push(saved.pet);
    const { hunger, hydration, mood } = saved.pet.needs;
    rows.push({ at: `${visit.day}d${visit.minute}m`, hunger, hydration, mood, health: saved.pet.health, coins: saved.pet.coins });
  }
  return { rows, pets, rewards, end: savedState(store) };
}

const reopenedRuns = new Map<string, Promise<Outcome>>();
/** 每次重開的那一份結果只算一次，供多項檢查共用。 */
function reopenedOf(player: PlayerId, level: Level): Promise<Outcome> {
  const key = `${player}/${level}`;
  const run = reopenedRuns.get(key) ?? play(player, level);
  reopenedRuns.set(key, run);
  return run;
}

const report: { readonly title: string; readonly outcome: Outcome }[] = [];

describe.each(PLAYERS)('90 天玩家：%s', (player) => {
  it.each(LEVELS)('食性 %s：每次重開都正常，且與一直開著的結果相同', async (level) => {
    const reopened = await reopenedOf(player, level);
    report.push({ title: `${PLAYER_NAMES[player]}｜${LEVEL_NAMES[level]}`, outcome: reopened });
    const open = await play(player, level, { keepOpen: true });
    expect(open.pets.length).toBe(reopened.pets.length);
    // 積分不比：跨日獎勵只在跨日後第一次結算時判定，開著與重開的判定時間本來就不同（§8.C.3 第 4 點）。
    // 小怪癖也不比：貓在玩家面前做出該行為才揭露（§3.3、§8.B.5 第 8 點），一直開著的看得到較多；只檢查揭露的都是牠真的有的。
    for (const [i, pet] of open.pets.entries()) {
      const other = reopened.pets[i]!;
      expect(firstDifference({ ...other, coins: 0, discoveredQuirks: [] }, { ...pet, coins: 0, discoveredQuirks: [] }), `第 ${i + 1} 次上線`).toBeNull();
      for (const p of [pet, other]) expect(p.quirks, `第 ${i + 1} 次上線`).toEqual(expect.arrayContaining([...(p.discoveredQuirks ?? [])]));
    }
    expect(reopened.end.pet.ageInDays).toBe(DAYS - 1);
    // 每天都完整照顧的玩家，第 3、6、9…天各得一次獎勵（§8.C.3 第 5 點）。
    if (player === 'diligent' || player === 'busy') expect(reopened.rewards).toBe(DAYS / 3);
  });
});

it('亂點時存檔失敗、寫入前被關掉：不留半套結果，下次照常開啟', async () => {
  for (const level of LEVELS) await play('chaotic', level, { faults: true });
  const faults = playerScript('chaotic', DAYS, SEED).flatMap((v) => (v.fault === undefined ? [] : [Object.keys(v.fault)[0]]));
  expect(new Set(faults)).toEqual(new Set(['saveFailsAt', 'killedAtLastAction']));
});

it('長期不上線：劇本確實空了 14 天，回來後貓仍在且能救回', async () => {
  const days = playerScript('absent', DAYS, SEED).map((v) => v.day);
  expect(days.filter((d) => d >= ABSENT_FROM_DAY && d < ABSENT_FROM_DAY + ABSENT_DAYS)).toEqual([]);
  for (const level of LEVELS) {
    const { pets } = await reopenedOf('absent', level);
    const back = days.findIndex((d) => d >= ABSENT_FROM_DAY + ABSENT_DAYS);
    expect(pets[back]!.health).toBeLessThan(40);
    expect(pets.at(-1)!.health).toBeGreaterThan(pets[back]!.health);
  }
});

describe('固定情境', () => {
  /** 失敗訊息：玩家、種子與第幾天（領養當天為第 1 天）。 */
  const tag = (clock: AppClock, what: string): string => {
    const day = localDay(clock) - localDay({ ...clock, wallMs: ADOPT_AT }) + 1;
    return `固定情境玩家／${LEVEL_NAMES.normal}／${SEED}／第 ${day} 天 ${what}`;
  };
  const open = async (at: number, tz = TZ) => {
    const store = new Map<string, string>();
    const clock: AppClock = { wallMs: ADOPT_AT, timezoneOffsetMinutes: TZ };
    await openPetApp(store, clock, catOf('normal'));
    clock.wallMs = at;
    clock.timezoneOffsetMinutes = tz;
    return { store, clock, app: await openPetApp(store, clock) };
  };
  const earned = async (app: PetApp, kind: InteractionKind, where: string): Promise<number> => {
    const before = app.state().pet.coins;
    const r = await app.interact(kind);
    expect(r.ok, where).toBe(true);
    return app.state().pet.coins - before;
  };

  it('半夜跨日：23:30 用完當天互動積分，00:10 重新計算', async () => {
    const { store, clock, app } = await open(DAY1 + 23.5 * HOUR);
    for (let i = 0; i < 5; i += 1) {
      const where = tag(clock, `半夜跨日 第 ${i + 1} 次摸摸`);
      expect(await earned(app, 'pet', where), where).toBe(5);
    }
    const full = tag(clock, '半夜跨日 達上限後摸摸');
    expect(await earned(app, 'pet', full), full).toBe(0);
    app.leave();
    clock.wallMs = DAY1 + DAY + 10 * MINUTE;
    const next = await openPetApp(store, clock);
    const nextDay = tag(clock, '半夜跨日 隔天摸摸');
    expect(await earned(next, 'pet', nextDay), nextDay).toBe(5);
  });

  it('來回跨時區：不重複給獎勵，貓齡不倒退，存檔仍可開啟', async () => {
    const { store, clock, app } = await open(DAY1 + 23 * HOUR);
    let current = app;
    let coins = 0;
    let age = current.state().pet.ageInDays;
    for (const tz of [540, 480, -480, 480, 540, 480]) {
      current.leave();
      clock.timezoneOffsetMinutes = tz;
      clock.wallMs += MINUTE;
      current = await openPetApp(store, clock);
      for (const kind of ['eat', 'water'] as const) await current.interact(kind);
      for (let i = 0; i < 6; i += 1) {
        const before = current.state().pet.coins;
        await current.interact('pet');
        coins += current.state().pet.coins - before;
      }
      checkState(current.state(), clock, tag(clock, `時區 ${tz}`));
      expect(current.state().pet.ageInDays, tag(clock, `時區 ${tz} 貓齡`)).toBeGreaterThanOrEqual(age);
      age = current.state().pet.ageInDays;
    }
    // 前後只跨過第 1、2 兩個本地日期，互動積分最多兩天份。
    expect(coins, tag(clock, '跨時區 互動積分合計')).toBeLessThanOrEqual(50);
  });

  it('時間被調回：不能互動、存檔不變；時間恢復後照常', async () => {
    const { store, clock, app } = await open(DAY1 + 12 * HOUR);
    await app.interact('eat');
    app.leave();
    const saved = JSON.stringify(savedState(store));
    clock.wallMs -= 2 * HOUR;
    const early = await openPetApp(store, clock);
    expect(await early.interact('pet'), tag(clock, '時間被調回 摸摸')).toEqual({ ok: false, message: CLOCK_ROLLBACK_MESSAGE });
    expect(JSON.stringify(savedState(store)), tag(clock, '時間被調回 存檔不變')).toBe(saved);
    early.leave();
    clock.wallMs += 3 * HOUR;
    const later = await openPetApp(store, clock);
    const back = tag(clock, '時間恢復後摸摸');
    expect(await earned(later, 'pet', back), back).toBe(5);
    expect(later.notices, back).toEqual([]);
  });
});

afterAll(() => {
  if (process.env['npm_lifecycle_event'] !== 'e2e:core') return;
  const dir = resolve(import.meta.dirname, '..', '..', 'test-results', '_tmp', 'e2e-core');
  mkdirSync(dir, { recursive: true });
  const n = (v: number): string => v.toFixed(1);
  const lines = report.map(({ title, outcome: { rows, rewards, end } }) => {
    const health = rows.map((r) => r.health);
    const mood = rows.map((r) => r.mood);
    const stats = end.pet.selfFeedingStats;
    return `| ${title} | ${rows.length - 1} | ${n(Math.min(...health))} | ${n(health.at(-1)!)} | ${n(Math.min(...mood))} | ${n(mood.reduce((a, b) => a + b, 0) / mood.length)} | ${end.pet.coins} | ${rewards} | ${stats?.meals ?? 0}／${stats?.drinks ?? 0} |`;
  });
  const head = ['玩家｜貓', '上線次數', '最低健康', '最後健康', '最低心情', '平均心情', '最後積分', '連續照顧獎勵', '自己吃／喝次數'];
  writeFileSync(
    join(dir, 'report.md'),
    `# 核心快轉 ${DAYS} 天\n\n- 種子：${SEED}\n- 數值取自每次上線結束時，兩次上線之間的低點不在表內。只供參考，不代表及格標準。\n- 是否通過以測試結果為準。\n\n| ${head.join(' | ')} |\n|${' --- |'.repeat(head.length)}\n${lines.join('\n')}\n`,
  );
  const csv = report.flatMap(({ title, outcome }) => outcome.rows.map((r) => [title, r.at, r.hunger, r.hydration, r.mood, r.health, r.coins].join(',')));
  writeFileSync(join(dir, 'visits.csv'), `\uFEFFplayer,at,hunger,hydration,mood,health,coins\n${csv.join('\n')}\n`);
  console.info(`報告：test-results/_tmp/e2e-core/report.md`);
});
