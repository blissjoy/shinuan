/** SHINUAN-AUDIO-01：玩家操作後貓叫哪一聲；用真實 GameSession（Game Core）。開發自測不等於獨立 QA 驗收。 */
import type { KittenView } from '@shinuan/adoption-flow';
import { createInitialDailyLimits, createSeededRandom, requestDailyLitter } from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';
import { buildAdoptedGameState, catBefore, catCueOf, createGameSession, type InteractionKind } from '../src/index';

const TZ = 480;
const NOON = Date.UTC(2026, 11, 1, 4);
/** 台北凌晨兩點，貓在睡覺。 */
const NIGHT = Date.UTC(2026, 11, 1, 18);
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

function makeKitten(): KittenView {
  const parent = (id: string) => BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.parentId === id)!;
  const r = requestDailyLitter(config, { dailyLimits: createInitialDailyLimits(NOON, TZ), activePendingLitter: null }, {
    father: parent('sys-domestic-m-ginger-tabby'), mother: parent('sys-domestic-f-calico'), litterSeed: 'cat-voice', nowTimestamp: NOON, timezoneOffsetMinutes: TZ,
  });
  if (!r.ok) throw new Error(r.reason);
  return { kitten: r.litter.kittens[0] } as unknown as KittenView;
}
const kitten = makeKitten();

function rig(needs: { hunger?: number; mood?: number } = {}, at = NOON) {
  const built = buildAdoptedGameState(config, { name: '小白', kitten }, { wallMs: at, timezoneOffsetMinutes: TZ });
  if (!built.ok) throw new Error(built.reason);
  const { state } = built;
  const io = { fail: false };
  const session = createGameSession({
    config, kitten, rng: createSeededRandom('voice'), initialSample: { wallMs: at, timezoneOffsetMinutes: TZ },
    initialState: { ...state, pet: { ...state.pet, needs: { hunger: 90, hydration: 90, mood: 80, ...needs } } },
    kv: { getItem: async () => null, removeItem: async () => undefined, setItem: async () => { if (io.fail) throw new Error('disk full'); } },
  });
  const act = async (kind: InteractionKind, ms: number) => {
    const before = catBefore(session);
    return catCueOf(kind, before, await session.applyInteraction(kind, { wallMs: at + ms, timezoneOffsetMinutes: TZ }));
  };
  return { act, io, session, advance: (ms: number) => session.advanceInMemory({ wallMs: at + ms, timezoneOffsetMinutes: TZ }) };
}

describe('catCueOf', () => {
  it('摸頭依心情：開心、抗議、生氣', async () => {
    expect(await rig({ mood: 80 }).act('pet', 1000)).toBe('pleased');
    expect(await rig({ mood: 46 }).act('pet', 1000)).toBe('pleased');
    expect(await rig({ mood: 44 }).act('pet', 1000)).toBe('sfx_cat_protest');
    expect(await rig({ mood: 21 }).act('pet', 1000)).toBe('sfx_cat_protest');
    expect(await rig({ mood: 19 }).act('pet', 1000)).toBe('sfx_cat_angry');
  });

  it('戳身體是好奇，心情低時抗議，連戳到生氣改為生氣', async () => {
    const r = rig();
    const heard = [];
    for (let i = 1; i <= 4; i++) heard.push(await r.act('poke', i * 500));
    expect(heard).toEqual(['sfx_cat_curious', 'sfx_cat_curious', 'sfx_cat_curious', 'sfx_cat_angry']);
    expect(await rig({ mood: 30 }).act('poke', 1000)).toBe('sfx_cat_protest');
    // 背對生氣的動作播完、還在冷卻：摸了也不會開心。
    expect(await r.act('pet', 10_000)).toBe('sfx_cat_protest');
    expect(await r.act('pet', 60_000)).toBe('pleased');
  });

  it('餓了倒飼料才期待；不餓、碗本來就滿、倒水都不叫', async () => {
    expect(await rig({ hunger: 50 }).act('eat', 1000)).toBe('sfx_cat_food_anticipation');
    expect(await rig({ hunger: 90 }).act('eat', 1000)).toBeNull();
    const full = rig({ hunger: 90 });
    await full.act('eat', 1000);
    expect(await full.act('eat', 2000)).toBeNull();
    expect(await rig({ hunger: 50 }).act('water', 1000)).toBeNull();
  });

  it('半夜摸醒睡著的貓是睡醒；還在醒來時再點不重複', async () => {
    const r = rig({}, NIGHT);
    await r.advance(60_000);
    expect(r.session.getEngine().getViewModel().display.isSleeping).toBe(true);
    expect(await r.act('pet', 61_000)).toBe('sfx_cat_wake_up');
    expect(await r.act('pet', 62_300)).toBeNull();
    expect(await r.act('poke', 62_800)).toBeNull();
  });

  it('存檔失敗與其他操作不叫', async () => {
    const r = rig();
    r.io.fail = true;
    expect(await r.act('pet', 1000)).toBeNull();
    const ok = rig();
    for (const kind of ['play', 'lock_door', 'unlock_door', 'clean_litter_box', 'empty_food'] as const) expect(await ok.act(kind, 1000)).toBeNull();
  });
});
