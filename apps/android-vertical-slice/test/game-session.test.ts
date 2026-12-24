/**
 * #323 PR-2 批 B：v2 存檔遷移（adoption-ux）與 Game Session（單一寫入者、回滾、時鐘回撥）單元測試。
 * 對照 design.md §8 第 1～7 條。開發自測不等於獨立 QA 驗收。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import {
  adoptNewPet,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  requestDailyLitter,
  type AdoptionBaseState,
} from '@shinuan/game-core';
import { describe, expect, it, vi } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../../packages/config-loader/src/defaults-preset-parents';
import { clearAllPersisted } from '../src/view-model/adoption-ux';
import {
  ADOPTED_STORAGE_KEY,
  CLOCK_ROLLBACK_MESSAGE,
  SAVE_FAILED_MESSAGE,
  buildAdoptedGameState,
  createGameSession,
  homeInteractionDisabled,
  homeStageTapDisabled,
  loadAdoptedSave,
  serializeAdopted,
  serializeAdoptedV2,
  type AsyncKeyValueStorage,
  type SessionAffordances,
} from '@shinuan/pet-session';

/** 包一層引擎以記錄 `setAffordances`（引擎物件已凍結，無法直接 spy）；其餘行為原樣轉交。 */
const affordanceCalls = vi.hoisted(() => [] as unknown[]);
vi.mock('@shinuan/game-core', async (importOriginal) => {
  const original = await importOriginal<{ createGameEngine: typeof createGameEngine }>();
  return {
    ...original,
    createGameEngine: (options: Parameters<typeof createGameEngine>[0]) => {
      const engine = original.createGameEngine(options);
      return {
        ...engine,
        setAffordances: (next: Parameters<typeof engine.setAffordances>[0]) => {
          affordanceCalls.push(next);
          engine.setAffordances(next);
        },
      };
    },
  };
});

const TZ = 480;
const T0 = Date.UTC(2026, 11, 1, 4, 0, 0);
const FATHER_ID = 'sys-domestic-m-ginger-tabby';
const MOTHER_ID = 'sys-domestic-f-calico';
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const sampleAt = (wallMs: number) => ({ wallMs, timezoneOffsetMinutes: TZ });

function parentOf(id: string) {
  const p = BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((x) => x.parentId === id);
  if (p === undefined) throw new Error(id);
  return p;
}

interface Found {
  readonly view: KittenView;
  readonly viaLitterQuirks: readonly string[];
  readonly hasQuirks: boolean;
}

/** 以真實 litter 流程找出 quirks 非空與空各一隻，並記下 adoptNewPet（litter）的 quirks 作為對照。 */
function findKittens(): { withQuirks: Found; withoutQuirks: Found } {
  let withQuirks: Found | null = null;
  let withoutQuirks: Found | null = null;
  for (let i = 0; i < 60 && (withQuirks === null || withoutQuirks === null); i += 1) {
    const base0: AdoptionBaseState = { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null };
    const r = requestDailyLitter(config, base0, {
      father: parentOf(FATHER_ID),
      mother: parentOf(MOTHER_ID),
      litterSeed: `session-litter-${i}`,
      nowTimestamp: T0,
      timezoneOffsetMinutes: TZ,
    });
    if (!r.ok) throw new Error(r.reason);
    const base = { ...r.state, activePendingLitter: r.litter };
    for (const k of r.litter.kittens) {
      const a = adoptNewPet(config, base, { mode: 'litter', kittenId: k.kittenId, name: '小白' }, T0);
      if (!a.ok) throw new Error(a.reason);
      const found: Found = { view: { kitten: k } as unknown as KittenView, viaLitterQuirks: a.pet.quirks, hasQuirks: a.pet.quirks.length > 0 };
      if (found.hasQuirks && withQuirks === null) withQuirks = found;
      if (!found.hasQuirks && withoutQuirks === null) withoutQuirks = found;
    }
  }
  if (withQuirks === null || withoutQuirks === null) throw new Error('fixture kittens not found');
  return { withQuirks, withoutQuirks };
}

function memoryKv(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  const log = { sets: 0, failSet: false };
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      if (log.failSet) throw new Error('disk full');
      log.sets += 1;
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  };
  return { kv, data, log };
}

const { withQuirks, withoutQuirks } = findKittens();

async function sessionFor(found: Found, kvBox = memoryKv()) {
  const built = buildAdoptedGameState(config, { name: '小白', kitten: found.view }, sampleAt(T0));
  if (!built.ok) throw new Error(built.reason);
  kvBox.log.sets = 0;
  const session = createGameSession({
    config,
    initialState: built.state,
    kitten: found.view,
    kv: kvBox.kv,
    rng: createSeededRandom('test-session'),
    initialSample: sampleAt(T0),
  });
  return { session, ...kvBox, state0: built.state };
}

describe('§8-1 新領養（buildAdoptedGameState）', () => {
  for (const [label, found] of [['quirks 非空', withQuirks], ['quirks 為空', withoutQuirks]] as const) {
    it(`${label}：genetics／basePersonality 與預覽相等，needs 100、積分 200、時間為樣本`, () => {
      const b = buildAdoptedGameState(config, { name: '小白', kitten: found.view }, sampleAt(T0 + 5000));
      if (!b.ok) throw new Error(b.reason);
      const pet = b.state.pet;
      const prev = found.view.kitten;
      expect(pet.genetics).toEqual(prev.genetics);
      expect(pet.basePersonality).toEqual(prev.basePersonality);
      expect(pet.id).toBe(prev.kittenId);
      expect(pet.needs).toEqual({ hunger: 100, hydration: 100, mood: 100 });
      expect(pet.coins).toBe(200);
      expect(pet.lastSimulatedAt).toBe(T0 + 5000);
      expect(pet.quirks).toEqual(found.viaLitterQuirks);
      expect(pet.quirks.length > 0).toBe(prev.hasHiddenQuirks);
    });
  }
});

describe('§8-2 v1 遷移', () => {
  for (const [label, found] of [['quirks 非空', withQuirks], ['quirks 為空', withoutQuirks]] as const) {
    it(`${label}：名字與 kitten 不變、quirks 與領養路徑相同、只寫回一次`, async () => {
      const box = memoryKv({ [ADOPTED_STORAGE_KEY]: serializeAdopted({ name: '小白', kitten: found.view }) });
      const r = await loadAdoptedSave(box.kv, config, sampleAt(T0 + 9000));
      if (r.kind !== 'ok') throw new Error(r.kind);
      expect(r.migrated).toBe(true);
      expect(r.saveFailed).toBe(false);
      expect(r.adopted.name).toBe('小白');
      expect(r.adopted.kitten).toEqual(found.view);
      expect(r.gameState.pet.quirks).toEqual(found.viaLitterQuirks);
      expect(r.gameState.pet.lastSimulatedAt).toBe(T0 + 9000);
      expect(box.log.sets).toBe(1);
      const saved = JSON.parse(box.data.get(ADOPTED_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
      expect(saved.adoptedSaveVersion).toBe(2);
      expect(saved.name).toBe('小白');
      // 再次載入走 v2 路徑，不再遷移、不再寫入
      const again = await loadAdoptedSave(box.kv, config, sampleAt(T0 + 99999));
      if (again.kind !== 'ok') throw new Error(again.kind);
      expect(again.migrated).toBe(false);
      expect(again.gameState.pet.lastSimulatedAt).toBe(T0 + 9000);
      expect(box.log.sets).toBe(1);
    });
  }

  it('寫回失敗：以記憶體狀態繼續並標示 saveFailed，v1 資料原封不動、可再次遷移', async () => {
    const v1 = serializeAdopted({ name: '小白', kitten: withQuirks.view });
    const box = memoryKv({ [ADOPTED_STORAGE_KEY]: v1 });
    box.log.failSet = true;
    const r = await loadAdoptedSave(box.kv, config, sampleAt(T0));
    if (r.kind !== 'ok') throw new Error(r.kind);
    expect(r.saveFailed).toBe(true);
    expect(box.data.get(ADOPTED_STORAGE_KEY)).toBe(v1);
    box.log.failSet = false;
    const retry = await loadAdoptedSave(box.kv, config, sampleAt(T0 + 1000));
    expect(retry.kind === 'ok' && retry.migrated && !retry.saveFailed).toBe(true);
  });

  it('重建與存檔不符（D-263-37）：沿用存檔外觀與個性、quirks 為空、只記日誌', () => {
    const k = withQuirks.view.kitten;
    const orig = k.basePersonality.affection;
    const tampered = { kitten: { ...k, basePersonality: { ...k.basePersonality, affection: orig === 50 ? 51 : 50 } } } as unknown as KittenView;
    const logs: string[] = [];
    const b = buildAdoptedGameState(config, { name: '小白', kitten: tampered }, sampleAt(T0), (m) => logs.push(m));
    if (!b.ok) throw new Error(b.reason);
    expect(b.quirksRebuilt).toBe(false);
    expect(b.state.pet.quirks).toEqual([]);
    expect(b.state.pet.basePersonality).toEqual(tampered.kitten.basePersonality);
    expect(logs.length).toBeGreaterThan(0);
  });

  it('查不到父母：沿用存檔外觀、quirks 為空', () => {
    const k = withQuirks.view.kitten;
    const orphan = { kitten: { ...k, genetics: { ...k.genetics, fatherPetId: 'no-such-parent' } } } as unknown as KittenView;
    const logs: string[] = [];
    const b = buildAdoptedGameState(config, { name: '小白', kitten: orphan }, sampleAt(T0), (m) => logs.push(m));
    if (!b.ok) throw new Error(b.reason);
    expect(b.state.pet.quirks).toEqual([]);
    expect(b.state.pet.genetics).toEqual(orphan.kitten.genetics);
    expect(logs.length).toBeGreaterThan(0);
  });
});

describe('§8-3 讀取各種存檔', () => {
  it('無鍵→none；損毀→corrupt（不寫）；未來版本→future（不寫、不覆蓋）', async () => {
    expect((await loadAdoptedSave(memoryKv().kv, config, sampleAt(T0))).kind).toBe('none');
    const bad = memoryKv({ [ADOPTED_STORAGE_KEY]: '{not json' });
    expect((await loadAdoptedSave(bad.kv, config, sampleAt(T0))).kind).toBe('corrupt');
    expect(bad.log.sets).toBe(0);
    const future = JSON.stringify({ adoptedSaveVersion: 3, name: '小白', kitten: withQuirks.view });
    const fb = memoryKv({ [ADOPTED_STORAGE_KEY]: future });
    const r = await loadAdoptedSave(fb.kv, config, sampleAt(T0));
    expect(r).toEqual({ kind: 'future', version: 3 });
    expect(fb.log.sets).toBe(0);
    expect(fb.data.get(ADOPTED_STORAGE_KEY)).toBe(future);
  });

  it('Codex R1：有 name／kittenId 但外觀或個性缺失→corrupt（不寫、不拋例外）', async () => {
    for (const drop of ['genetics', 'basePersonality'] as const) {
      const kitten = { ...withQuirks.view, kitten: { ...withQuirks.view.kitten, [drop]: undefined } };
      const box = memoryKv({ [ADOPTED_STORAGE_KEY]: JSON.stringify({ name: '小白', kitten }) });
      await expect(loadAdoptedSave(box.kv, config, sampleAt(T0))).resolves.toEqual({ kind: 'corrupt' });
      expect(box.log.sets).toBe(0);
    }
    // 較新版本存檔即使結構不同，也必須判為 future（不得誤判 corrupt 而被覆寫）。
    const odd = JSON.stringify({ adoptedSaveVersion: 3, name: '小白', kitten: { kitten: { kittenId: 'k-1' } } });
    const fb = memoryKv({ [ADOPTED_STORAGE_KEY]: odd });
    await expect(loadAdoptedSave(fb.kv, config, sampleAt(T0))).resolves.toEqual({ kind: 'future', version: 3 });
    expect(fb.log.sets).toBe(0);
  });

  it('D-263-40：較新版本存檔缺 name／kittenId 仍判定 future、不覆寫；非 JSON 為 corrupt', async () => {
    for (const body of [{ adoptedSaveVersion: 3 }, { adoptedSaveVersion: 9, kitten: {} }, { adoptedSaveVersion: 3, name: 5 }]) {
      const text = JSON.stringify(body);
      const fb = memoryKv({ [ADOPTED_STORAGE_KEY]: text });
      await expect(loadAdoptedSave(fb.kv, config, sampleAt(T0))).resolves.toEqual({ kind: 'future', version: body.adoptedSaveVersion });
      expect(fb.log.sets).toBe(0);
      expect(fb.data.get(ADOPTED_STORAGE_KEY)).toBe(text);
    }
    const bad = memoryKv({ [ADOPTED_STORAGE_KEY]: '{not json' });
    await expect(loadAdoptedSave(bad.kv, config, sampleAt(T0))).resolves.toEqual({ kind: 'corrupt' });
    expect(bad.log.sets).toBe(0);
  });

  it('D-263-40：互動鎖住時摸頭／餵食／睡覺醒來／喝水四顆按鈕皆停用，未鎖定皆可用', () => {
    expect(homeInteractionDisabled(true)).toEqual({ pet: true, play: true, eat: true, sleep: true, water: true });
    expect(homeInteractionDisabled(false)).toEqual({ pet: false, play: false, eat: false, sleep: false, water: false });
  });

  it('N8／N7：舞台點擊與摸頭按鈕由同一旗標決定停用', () => {
    for (const locked of [true, false]) {
      expect(homeStageTapDisabled(locked)).toBe(homeInteractionDisabled(locked).pet);
    }
    expect(homeStageTapDisabled(true)).toBe(true);
    expect(homeStageTapDisabled(false)).toBe(false);
  });

  it('Codex R1：外觀內容異常無法建立→unmigratable（不寫、不拋例外）', async () => {
    const kitten = { ...withQuirks.view, kitten: { ...withQuirks.view.kitten, genetics: {} } };
    const box = memoryKv({ [ADOPTED_STORAGE_KEY]: JSON.stringify({ name: '小白', kitten }) });
    const r = await loadAdoptedSave(box.kv, config, sampleAt(T0));
    expect(r.kind).toBe('unmigratable');
    expect(box.log.sets).toBe(0);
  });

  it('Codex R1：重建過程拋例外→unmigratable 並記日誌（例外不逸出）', async () => {
    const throwingConfig = Object.defineProperty({ ...config }, 'presetParents', {
      get() {
        throw new Error('boom');
      },
    }) as typeof config;
    const box = memoryKv({ [ADOPTED_STORAGE_KEY]: JSON.stringify({ name: '小白', kitten: withQuirks.view }) });
    const logs: string[] = [];
    const r = await loadAdoptedSave(box.kv, throwingConfig, sampleAt(T0), (m) => logs.push(m));
    expect(r.kind).toBe('unmigratable');
    expect(r.kind === 'unmigratable' && r.reason).toContain('boom');
    expect(box.log.sets).toBe(0);
    expect(logs.some((m) => m.includes('boom'))).toBe(true);
  });

  it('v2 缺 gameState 或 pet.id 與 kittenId 不符：以存檔外觀重新建立（不丟掉貓）', async () => {
    const built = buildAdoptedGameState(config, { name: '小白', kitten: withQuirks.view }, sampleAt(T0));
    if (!built.ok) throw new Error(built.reason);
    const missing = memoryKv({ [ADOPTED_STORAGE_KEY]: JSON.stringify({ adoptedSaveVersion: 2, name: '小白', kitten: withQuirks.view }) });
    const r1 = await loadAdoptedSave(missing.kv, config, sampleAt(T0));
    expect(r1.kind === 'ok' && r1.migrated).toBe(true);
    const other = buildAdoptedGameState(config, { name: '小白', kitten: withoutQuirks.view }, sampleAt(T0));
    if (!other.ok) throw new Error(other.reason);
    const mismatch = memoryKv({ [ADOPTED_STORAGE_KEY]: serializeAdoptedV2({ name: '小白', kitten: withQuirks.view, gameState: other.state }) });
    const r2 = await loadAdoptedSave(mismatch.kv, config, sampleAt(T0));
    expect(r2.kind === 'ok' && r2.migrated && r2.gameState.pet.id === withQuirks.view.kitten.kittenId).toBe(true);
  });

  it('v2 正常：直接使用，pet.name 為名字唯一來源', async () => {
    const built = buildAdoptedGameState(config, { name: '小白', kitten: withQuirks.view }, sampleAt(T0));
    if (!built.ok) throw new Error(built.reason);
    const text = serializeAdoptedV2({ name: 'ignored', kitten: withQuirks.view, gameState: built.state });
    expect((JSON.parse(text) as { name: string }).name).toBe('小白');
    const r = await loadAdoptedSave(memoryKv({ [ADOPTED_STORAGE_KEY]: text }).kv, config, sampleAt(T0 + 1));
    expect(r.kind === 'ok' && !r.migrated && r.gameState.pet.lastSimulatedAt === T0).toBe(true);
  });
});

describe('§8-4 寫入失敗回滾', () => {
  it('setItem 失敗：狀態回到互動前、提示儲存失敗；成功不提示', async () => {
    const s = await sessionFor(withQuirks);
    const before = s.session.getEngine().getState();
    s.log.failSet = true;
    const bad = await s.session.applyInteraction('pet', sampleAt(T0 + 60_000));
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.kind).toBe('SAVE_FAILED');
      expect(bad.message).toBe(SAVE_FAILED_MESSAGE);
    }
    expect(s.session.getEngine().getState()).toEqual(before);
    s.log.failSet = false;
    const ok = await s.session.applyInteraction('pet', sampleAt(T0 + 60_000));
    expect(ok.ok).toBe(true);
    expect(s.log.sets).toBe(1);
    expect(s.session.getEngine().getState()).not.toEqual(before);
  });
});

describe('§8-5 時鐘回撥', () => {
  it('回撥被拒：提示手機時間異常、不寫存檔、狀態不變', async () => {
    const s = await sessionFor(withoutQuirks);
    const first = await s.session.applyInteraction('pet', sampleAt(T0 + 600_000));
    expect(first.ok).toBe(true);
    const sets = s.log.sets;
    const state = s.session.getEngine().getState();
    for (const kind of ['pet', 'eat', 'water', 'poke'] as const) {
      const r = await s.session.applyInteraction(kind, sampleAt(T0 + 60_000));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.kind).toBe('CLOCK_ROLLBACK');
        expect(r.message).toBe(CLOCK_ROLLBACK_MESSAGE);
      }
    }
    expect(s.log.sets).toBe(sets);
    expect(s.session.getEngine().getState()).toEqual(state);
    const fg = await s.session.advanceToForeground(sampleAt(T0 + 60_000));
    expect(fg.ok).toBe(false);
    expect(s.log.sets).toBe(sets);
  });
});

describe('§8-6／7 單一寫入者、回前景補算、清除', () => {
  it('同時送出多筆互動：依序執行、存檔次數等於成功筆數、寫入內容為最新狀態', async () => {
    const s = await sessionFor(withQuirks);
    const results = await Promise.all([
      s.session.applyInteraction('eat', sampleAt(T0 + 1000)),
      s.session.applyInteraction('water', sampleAt(T0 + 2000)),
      s.session.applyInteraction('pet', sampleAt(T0 + 3000)),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(s.log.sets).toBe(3);
    const saved = JSON.parse(s.data.get(ADOPTED_STORAGE_KEY) ?? '{}') as { gameState: { pet: { lastSimulatedAt: number } } };
    expect(saved.gameState.pet.lastSimulatedAt).toBe(T0 + 3000);
  });

  it('回前景：advanceTo 一次補算並寫回；需求衰退、可讀 getNeedsAndCoins', async () => {
    const s = await sessionFor(withoutQuirks);
    const r = await s.session.advanceToForeground(sampleAt(T0 + 6 * 3_600_000));
    expect(r.ok).toBe(true);
    expect(s.log.sets).toBe(1);
    const n = s.session.getNeedsAndCoins();
    expect(n.hunger).toBeLessThan(100);
    expect(Number.isInteger(n.coins)).toBe(true);
    const saved = JSON.parse(s.data.get(ADOPTED_STORAGE_KEY) ?? '{}') as { gameState: { pet: { lastSimulatedAt: number } } };
    expect(saved.gameState.pet.lastSimulatedAt).toBe(T0 + 6 * 3_600_000);
  });

  it('clearAllPersisted 一個鍵內清除需求與積分；重新領養從 100／200 起算', async () => {
    const s = await sessionFor(withQuirks);
    await s.session.applyInteraction('pet', sampleAt(T0 + 1000));
    expect((await clearAllPersisted(s.kv)).ok).toBe(true);
    expect(s.data.has(ADOPTED_STORAGE_KEY)).toBe(false);
    const fresh = buildAdoptedGameState(config, { name: '小黑', kitten: withQuirks.view }, sampleAt(T0 + 9000));
    if (!fresh.ok) throw new Error(fresh.reason);
    expect(fresh.state.pet.needs).toEqual({ hunger: 100, hydration: 100, mood: 100 });
    expect(fresh.state.pet.coins).toBe(200);
  });
});

describe('#325 批 2b 前景定時推進 advanceInMemory（P-7 T1）', () => {
  it('只推進記憶體狀態、不寫存檔；之後的互動以更新後的時鐘為準', async () => {
    const s = await sessionFor(withoutQuirks);
    const r = await s.session.advanceInMemory(sampleAt(T0 + 3_600_000));
    expect(r.ok).toBe(true);
    expect(s.log.sets).toBe(0);
    expect(s.session.getEngine().getState().pet.lastSimulatedAt).toBe(T0 + 3_600_000);
    const n = await s.session.applyInteraction('pet', sampleAt(T0 + 3_660_000));
    expect(n.ok).toBe(true);
    expect(s.log.sets).toBe(1);
  });
  it('N7：引擎推進拋例外→回滾狀態、回 ENGINE_ERROR、不寫存檔、不外拋', async () => {
    const built = buildAdoptedGameState(config, { name: '小白', kitten: withoutQuirks.view }, sampleAt(T0));
    if (!built.ok) throw new Error(built.reason);
    // 非有限時間戳使 engine.advanceTo 的 assertTimestamp 拋例外。
    const box = memoryKv();
    const session = createGameSession({
      config,
      initialState: built.state,
      kitten: withoutQuirks.view,
      kv: box.kv,
      rng: createSeededRandom('test-session'),
      initialSample: sampleAt(T0),
    });
    const r = await session.advanceInMemory(sampleAt(Number.NaN));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('ENGINE_ERROR');
    expect(session.getEngine().getState().pet.lastSimulatedAt).toBe(T0);
    expect(box.log.sets).toBe(0);
  });
  it('時鐘回撥被拒、不寫存檔；與互動共用佇列依序執行', async () => {
    const s = await sessionFor(withoutQuirks);
    const [a, b] = await Promise.all([
      s.session.advanceInMemory(sampleAt(T0 + 600_000)),
      s.session.advanceInMemory(sampleAt(T0 + 60_000)),
    ]);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.kind).toBe('CLOCK_ROLLBACK');
    expect(s.log.sets).toBe(0);
  });
});

/** 本地 2026-12-01 23:59:00（TZ +480）；`MIDNIGHT` 為其後的本地午夜。 */
const BEFORE_MIDNIGHT = Date.UTC(2026, 11, 1, 15, 59, 0);
const MIDNIGHT = BEFORE_MIDNIGHT + 60_000;
const NO_AFFORDANCES: SessionAffordances = { canWalk: false, canJump: false, onPlatform: false };

interface SavedShape {
  readonly gameState: { readonly pet: { readonly lastSimulatedAt: number; readonly coins: number } };
}

function savedPet(data: Map<string, string>) {
  return (JSON.parse(data.get(ADOPTED_STORAGE_KEY) ?? '{}') as SavedShape).gameState.pet;
}

/** 指定起始時間與需求／健康的 session。 */
function sessionAt(start: number, patch: { readonly health?: number; readonly needs?: Record<string, number> } = {}) {
  const box = memoryKv();
  const built = buildAdoptedGameState(config, { name: '小白', kitten: withoutQuirks.view }, sampleAt(start));
  if (!built.ok) throw new Error(built.reason);
  const initialState = { ...built.state, pet: { ...built.state.pet, ...patch } } as typeof built.state;
  const session = createGameSession({
    config,
    initialState,
    kitten: withoutQuirks.view,
    kv: box.kv,
    rng: createSeededRandom('test-session'),
    initialSample: sampleAt(start),
  });
  return { session, ...box };
}

/** 讓 `setItem` 停住，直到呼叫 `release`。 */
function gatedSession(start: number) {
  const data = new Map<string, string>();
  const gate = { writes: 0, release: (): void => undefined };
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => data.get(k) ?? null,
    setItem: (k, v) =>
      new Promise<void>((resolve) => {
        gate.release = () => {
          gate.writes += 1;
          data.set(k, v);
          resolve();
        };
      }),
    removeItem: async (k) => {
      data.delete(k);
    },
  };
  const built = buildAdoptedGameState(config, { name: '小白', kitten: withoutQuirks.view }, sampleAt(start));
  if (!built.ok) throw new Error(built.reason);
  const session = createGameSession({
    config,
    initialState: built.state,
    kitten: withoutQuirks.view,
    kv,
    rng: createSeededRandom('test-session'),
    initialSample: sampleAt(start),
  });
  return { session, data, gate };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('#325 PR-2c runBridge：佇列與 affordances', () => {
  it('與畫面互動共用同一佇列：橋接工作未結束前，後到的互動不執行', async () => {
    const s = await sessionFor(withoutQuirks);
    const order: string[] = [];
    let release: () => void = () => undefined;
    const bridge = s.session.runBridge(NO_AFFORDANCES, async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      order.push('bridge');
      return 'done';
    });
    const tap = s.session.applyInteraction('pet', sampleAt(T0 + 1000)).then(() => order.push('tap'));
    await flush();
    expect(order).toEqual([]);
    expect(s.log.sets).toBe(0);
    release();
    await expect(bridge).resolves.toBe('done');
    await tap;
    expect(order).toEqual(['bridge', 'tap']);
  });

  it('工作期間套用傳入值，結束後清回缺省', async () => {
    const s = await sessionFor(withoutQuirks);
    const given = { ...NO_AFFORDANCES };
    affordanceCalls.length = 0;
    await s.session.runBridge(given, async () => {
      expect(affordanceCalls).toEqual([given]);
    });
    expect(affordanceCalls).toHaveLength(2);
    expect(affordanceCalls[1]).toBeUndefined();
  });

  it('工作拋例外：例外外傳、affordances 已清除、佇列不中斷', async () => {
    const s = await sessionFor(withoutQuirks);
    affordanceCalls.length = 0;
    const bad = s.session.runBridge(NO_AFFORDANCES, async () => {
      throw new Error('boom');
    });
    const next = s.session.applyInteraction('pet', sampleAt(T0 + 1000));
    await expect(bad).rejects.toThrow('boom');
    expect(affordanceCalls[affordanceCalls.length - 1]).toBeUndefined();
    expect((await next).ok).toBe(true);
    await expect(s.session.runBridge(NO_AFFORDANCES, async () => 1)).resolves.toBe(1);
  });
});

describe('#325 PR-2c BridgeOps', () => {
  it('雙擊手勢：第 2 下帶 double_tap ➔ belly_roll，且照走存檔與互動結算', async () => {
    const s = await sessionFor(withoutQuirks);
    await s.session.runBridge(NO_AFFORDANCES, async (ops) => {
      const first = await ops.applyInteraction('pet', sampleAt(T0 + 1000));
      expect(first.ok && first.outcome?.status).toBe('executed');
      expect(s.session.getEngine().getLastDecision().animationId).not.toBe('belly_roll');
      const second = await ops.applyInteraction('pet', sampleAt(T0 + 1500), 'double_tap');
      expect(second.ok && second.outcome?.status).toBe('executed');
      expect(s.session.getEngine().getLastDecision().animationId).toBe('belly_roll');
    });
    expect(s.log.sets).toBe(2);
  });

  it('推進與落地不寫存檔；resetBehaviorRuntime 只重建行為狀態、寵物狀態不變', async () => {
    const s = await sessionFor(withoutQuirks);
    await s.session.runBridge(NO_AFFORDANCES, async (ops) => {
      await ops.applyInteraction('pet', sampleAt(T0 + 1000));
      await ops.applyInteraction('pet', sampleAt(T0 + 1500), 'double_tap');
      const sets = s.log.sets;
      expect((await ops.advanceForBridge(sampleAt(T0 + 2000))).ok).toBe(true);
      expect((await ops.applyLanding(0, sampleAt(T0 + 2500))).ok).toBe(true);
      expect(s.log.sets).toBe(sets);
      const pet = s.session.getEngine().getState().pet;
      ops.resetBehaviorRuntime();
      const after = s.session.getEngine().getState().pet;
      expect({ needs: after.needs, health: after.health, coins: after.coins, at: after.lastSimulatedAt }).toEqual({
        needs: pet.needs,
        health: pet.health,
        coins: pet.coins,
        at: pet.lastSimulatedAt,
      });
      expect(s.session.getEngine().getLastDecision().animationId).not.toBe('belly_roll');
    });
  });

  it('時鐘回撥：推進與落地回 CLOCK_ROLLBACK、不寫、狀態不變', async () => {
    const s = await sessionFor(withoutQuirks);
    await s.session.runBridge(NO_AFFORDANCES, async (ops) => {
      await ops.advanceForBridge(sampleAt(T0 + 600_000));
      const state = s.session.getEngine().getState();
      for (const r of [await ops.advanceForBridge(sampleAt(T0)), await ops.applyLanding(0.5, sampleAt(T0))]) {
        expect(!r.ok && r.kind).toBe('CLOCK_ROLLBACK');
      }
      expect(s.session.getEngine().getState()).toEqual(state);
    });
    expect(s.log.sets).toBe(0);
  });

  it('推進拋例外 ➔ ENGINE_ERROR、狀態回滾、不寫', async () => {
    const s = await sessionFor(withoutQuirks);
    const r = await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(Number.NaN)));
    expect(!r.ok && r.kind).toBe('ENGINE_ERROR');
    expect(s.session.getEngine().getState().pet.lastSimulatedAt).toBe(T0);
    expect(s.log.sets).toBe(0);
  });
});

describe('#325 PR-2c 畫面端與橋接的時間先後（D-263-20、契約 §7.3 第 2 點）', () => {
  const T = BEFORE_MIDNIGHT + 10_000;
  const bridgedTo = async (at: number) => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(at)));
    return s;
  };

  it.each([1, 5000])('橋接已推進到 %d ms 之後：互動、回前景、前景推進都照常結算', async (lead) => {
    const s = await bridgedTo(T + lead);
    expect((await s.session.advanceInMemory(sampleAt(T))).ok).toBe(true);
    expect((await s.session.advanceToForeground(sampleAt(T))).ok).toBe(true);
    expect((await s.session.applyInteraction('pet', sampleAt(T))).ok).toBe(true);
    expect(s.session.getEngine().getState().pet.lastSimulatedAt).toBe(T + lead);
  });

  it('相差 5001 ms：仍視為時鐘回撥而拒絕', async () => {
    const s = await bridgedTo(T + 5001);
    for (const r of [
      await s.session.advanceInMemory(sampleAt(T)),
      await s.session.advanceToForeground(sampleAt(T)),
      await s.session.applyInteraction('pet', sampleAt(T)),
    ]) {
      expect(!r.ok && r.kind).toBe('CLOCK_ROLLBACK');
    }
    expect(s.log.sets).toBe(0);
  });
});

describe('#325 PR-2c 跨日結算存檔（D-263-82 Q1）', () => {
  it('每秒推進跨過午夜：只寫一次，寫入內容含跨日後積分', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    await s.session.runBridge(NO_AFFORDANCES, async (ops) => {
      for (let t = BEFORE_MIDNIGHT + 1000; t <= MIDNIGHT + 60_000; t += 1000) {
        const r = await ops.advanceForBridge(sampleAt(t));
        expect(r.ok && r.saveFailed).toBe(false);
        expect(s.log.sets).toBe(t < MIDNIGHT ? 0 : 1);
      }
    });
    expect(savedPet(s.data).lastSimulatedAt).toBe(MIDNIGHT);
    expect(savedPet(s.data).coins).toBe(s.session.getEngine().getState().pet.coins);
  });

  it('落地指令觸發跨日：同樣寫一次', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    await s.session.runBridge(NO_AFFORDANCES, async (ops) => {
      await ops.applyLanding(0, sampleAt(MIDNIGHT + 1000));
      await ops.applyLanding(0, sampleAt(MIDNIGHT + 2000));
    });
    expect(s.log.sets).toBe(1);
  });

  it('前景推進先跨過午夜：本身不寫，由下一次橋接處理補寫一次', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    await s.session.advanceInMemory(sampleAt(MIDNIGHT + 1000));
    expect(s.log.sets).toBe(0);
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 2000)));
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 3000)));
    expect(s.log.sets).toBe(1);
  });

  it('寫入失敗：保留記憶體狀態並回 saveFailed，下次橋接再試，成功後不再寫', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    s.log.failSet = true;
    const bad = await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 1000)));
    expect(bad.ok && bad.saveFailed).toBe(true);
    expect(s.session.getEngine().getState().pet.lastSimulatedAt).toBe(MIDNIGHT + 1000);
    expect(s.data.has(ADOPTED_STORAGE_KEY)).toBe(false);
    s.log.failSet = false;
    const retry = await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 2000)));
    expect(retry.ok && retry.saveFailed).toBe(false);
    expect(s.log.sets).toBe(1);
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 3000)));
    expect(s.log.sets).toBe(1);
  });

  it('寫入失敗後由成功的互動存檔補上，不重複寫', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    s.log.failSet = true;
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 1000)));
    s.log.failSet = false;
    expect((await s.session.applyInteraction('pet', sampleAt(MIDNIGHT + 2000))).ok).toBe(true);
    await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 3000)));
    expect(s.log.sets).toBe(1);
  });
});

describe('#325 PR-2c close', () => {
  it('等待進行中的寫入結束才完成', async () => {
    const s = gatedSession(T0);
    const tap = s.session.applyInteraction('pet', sampleAt(T0 + 1000));
    await flush();
    let closed = false;
    const closing = s.session.close().then(() => {
      closed = true;
    });
    await flush();
    expect(closed).toBe(false);
    s.gate.release();
    await closing;
    expect(s.gate.writes).toBe(1);
    expect((await tap).ok).toBe(true);
  });

  it('停用後互動、回前景與跨日橋接推進都不寫存檔', async () => {
    const s = sessionAt(BEFORE_MIDNIGHT);
    await s.session.close();
    const tap = await s.session.applyInteraction('pet', sampleAt(BEFORE_MIDNIGHT + 1000));
    expect(!tap.ok && tap.kind).toBe('SAVE_FAILED');
    const bridged = await s.session.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(sampleAt(MIDNIGHT + 1000)));
    expect(bridged.ok && bridged.saveFailed).toBe(true);
    const fg = await s.session.advanceToForeground(sampleAt(MIDNIGHT + 2000));
    expect(fg.ok && fg.saveFailed).toBe(true);
    expect(s.log.sets).toBe(0);
  });
});

describe('#325 PR-2c 分段推進等價（派工包第 2 節第 1 點）', () => {
  /** 本地 06:00 起 12 小時，不跨午夜。 */
  const START = Date.UTC(2026, 10, 30, 22, 0, 0);
  const END = START + 12 * 3_600_000;
  const cases = [
    ['需求全滿', {}],
    ['需求偏低、健康 60', { health: 60, needs: { hunger: 30, hydration: 20, mood: 25 } }],
  ] as const;
  for (const [label, patch] of cases) {
    it(`${label}：每 1 秒與一次補算之需求／健康差 ≤ 1e-6`, async () => {
      const once = sessionAt(START, patch);
      const stepped = sessionAt(START, patch);
      expect((await once.session.advanceInMemory(sampleAt(END))).ok).toBe(true);
      await stepped.session.runBridge(NO_AFFORDANCES, async (ops) => {
        for (let t = START + 1000; t <= END; t += 1000) {
          const r = await ops.advanceForBridge(sampleAt(t));
          if (!r.ok) throw new Error(r.kind);
        }
      });
      const a = once.session.getNeedsAndCoins();
      const b = stepped.session.getNeedsAndCoins();
      for (const key of ['hunger', 'hydration', 'mood', 'health'] as const) {
        expect(Math.abs(a[key] - b[key])).toBeLessThanOrEqual(1e-6);
      }
      expect(b.coins).toBe(a.coins);
      expect(a.hunger).toBeLessThan(patch && 'needs' in patch ? 30 : 100);
      expect(stepped.session.getEngine().getState().pet.lastSimulatedAt).toBe(END);
      expect(stepped.log.sets).toBe(0);
    }, 60_000);
  }
});
