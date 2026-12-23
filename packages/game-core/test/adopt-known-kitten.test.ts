/**
 * #323 PR-2 批 A：`adoptKnownKitten`（D-263-37）單元測試。
 *
 * 涵蓋：與 `adoptNewPet` 一胎選領模式產生之 pet 深度相等（含 quirks 非空與空各至少 1 隻）、
 * 父母池缺失／父母 ID 查無／名稱不合法之錯誤與 `adoptNewPet` 一致、不消耗既有當胎。
 */
import { describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '@shinuan/contracts';
import {
  GameEngineError,
  adoptKnownKitten,
  adoptNewPet,
  createInitialDailyLimits,
  requestDailyLitter,
  type AdoptionBaseState,
} from '../src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';

const TZ = 480;
const NOON = Date.UTC(2026, 11, 1, 4, 0, 0);
const LATER = NOON + 3_600_000;
const FATHER_ID = 'sys-domestic-m-ginger-tabby';
const MOTHER_ID = 'sys-domestic-f-calico';

const config: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

function parent(id: string) {
  const found = BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.parentId === id);
  if (found === undefined) throw new Error(`missing preset parent ${id}`);
  return found;
}

function baseWithLitter(litterSeed: string): AdoptionBaseState & { activePendingLitter: NonNullable<AdoptionBaseState['activePendingLitter']> } {
  const base = { dailyLimits: createInitialDailyLimits(NOON, TZ), activePendingLitter: null };
  const requested = requestDailyLitter(config, base, {
    father: parent(FATHER_ID),
    mother: parent(MOTHER_ID),
    litterSeed,
    nowTimestamp: NOON,
    timezoneOffsetMinutes: TZ,
  });
  if (!requested.ok) throw new Error(requested.reason);
  return { ...requested.state, activePendingLitter: requested.litter };
}

describe('adoptKnownKitten', () => {
  it('與 adoptNewPet（litter）產生之 pet 深度相等，且涵蓋 quirks 非空與空', () => {
    let withQuirks = 0;
    let withoutQuirks = 0;
    for (let i = 0; i < 40 && (withQuirks < 1 || withoutQuirks < 1); i += 1) {
      const base = baseWithLitter(`known-litter-${i}`);
      for (const k of base.activePendingLitter.kittens) {
        const viaLitter = adoptNewPet(config, base, { mode: 'litter', kittenId: k.kittenId, name: '小三花' }, LATER);
        const viaKnown = adoptKnownKitten(
          config,
          { dailyLimits: base.dailyLimits },
          { kittenId: k.kittenId, fatherParentId: FATHER_ID, motherParentId: MOTHER_ID, name: '小三花' },
          LATER,
        );
        if (!viaLitter.ok || !viaKnown.ok) throw new Error('adoption failed');
        expect(viaKnown.pet).toEqual(viaLitter.pet);
        expect(viaKnown.state.pet).toEqual(viaLitter.state.pet);
        expect(viaKnown.state.accountMeta).toEqual(viaLitter.state.accountMeta);
        expect(viaKnown.state.activePendingLitter).toBeNull();
        if (viaKnown.pet.quirks.length > 0) withQuirks += 1;
        else withoutQuirks += 1;
      }
    }
    expect(withQuirks).toBeGreaterThanOrEqual(1);
    expect(withoutQuirks).toBeGreaterThanOrEqual(1);
  });

  it('確定性：同輸入兩次結果深度相等；既有當胎不被消耗', () => {
    const base = baseWithLitter('known-litter-keep');
    const request = { kittenId: 'any-kitten-id', fatherParentId: FATHER_ID, motherParentId: MOTHER_ID, name: '咪咪' };
    const a = adoptKnownKitten(config, base, request, NOON);
    const b = adoptKnownKitten(config, base, request, NOON);
    expect(a).toEqual(b);
    if (!a.ok) throw new Error(a.reason);
    expect(a.state.activePendingLitter).toEqual(base.activePendingLitter);
    expect(a.pet.id).toBe('any-kitten-id');
    expect(a.pet.lastSimulatedAt).toBe(NOON);
  });

  it('父母找不到 ➔ PRESET_PARENT_NOT_FOUND（同 adoptNewPet litter 經 confirmLitterAdoption 之原因）', () => {
    const base = { dailyLimits: createInitialDailyLimits(NOON, TZ) };
    expect(
      adoptKnownKitten(config, base, { kittenId: 'k', fatherParentId: 'nope', motherParentId: MOTHER_ID, name: '貓' }, NOON),
    ).toEqual({ ok: false, reason: 'PRESET_PARENT_NOT_FOUND' });
    expect(
      adoptKnownKitten(config, base, { kittenId: 'k', fatherParentId: FATHER_ID, motherParentId: 'nope', name: '貓' }, NOON),
    ).toEqual({ ok: false, reason: 'PRESET_PARENT_NOT_FOUND' });
    // adoptNewPet litter：當胎父母不在父母池時回相同原因
    const litterBase = baseWithLitter('known-litter-missing-parent');
    const { presetParents: _omit, ...rest } = config;
    const otherPool: ValidatedGameConfig = {
      ...rest,
      presetParents: { ...BUILT_IN_DEFAULT_PRESET_PARENTS, parents: BUILT_IN_DEFAULT_PRESET_PARENTS.parents.filter((p) => p.parentId !== FATHER_ID) },
    };
    const kittenId = litterBase.activePendingLitter.kittens[0]!.kittenId;
    expect(adoptNewPet(otherPool, litterBase, { mode: 'litter', kittenId, name: '貓' }, NOON)).toEqual({
      ok: false,
      reason: 'PRESET_PARENT_NOT_FOUND',
    });
  });

  it('父母池缺失 ➔ PRESET_PARENTS_UNAVAILABLE（同 adoptNewPet）', () => {
    const base = { dailyLimits: createInitialDailyLimits(NOON, TZ) };
    const { presetParents: _omit, ...noPresets } = config;
    const request = { kittenId: 'k', fatherParentId: FATHER_ID, motherParentId: MOTHER_ID, name: '貓' };
    expect(adoptKnownKitten(noPresets, base, request, NOON)).toEqual({ ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE' });
    expect(adoptNewPet(noPresets, base, { mode: 'litter', kittenId: 'k', name: '貓' }, NOON)).toEqual({
      ok: false,
      reason: 'PRESET_PARENTS_UNAVAILABLE',
    });
  });

  it('名稱不合法時拋出之錯誤與 adoptNewPet 一致', () => {
    const base = { dailyLimits: createInitialDailyLimits(NOON, TZ) };
    for (const name of ['', '一二三四五六七八九十一二三', 'bad\nname', 42 as unknown as string]) {
      let known: unknown;
      let viaNew: unknown;
      try {
        adoptKnownKitten(config, base, { kittenId: 'k', fatherParentId: FATHER_ID, motherParentId: MOTHER_ID, name }, NOON);
      } catch (e) {
        known = e;
      }
      try {
        adoptNewPet(config, base, { mode: 'litter', kittenId: 'k', name }, NOON);
      } catch (e) {
        viaNew = e;
      }
      expect(known).toBeInstanceOf(GameEngineError);
      expect(viaNew).toBeInstanceOf(GameEngineError);
      expect((known as GameEngineError).code).toBe((viaNew as GameEngineError).code);
      expect((known as GameEngineError).message).toBe((viaNew as GameEngineError).message);
    }
  });

  it('帳號名額已滿 ➔ ADOPTION_SLOT_LIMIT_REACHED', () => {
    const base: AdoptionBaseState = {
      dailyLimits: createInitialDailyLimits(NOON, TZ),
      accountMeta: { accountId: 'local-default-account', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: ['owned-1'] },
    };
    expect(
      adoptKnownKitten(config, base, { kittenId: 'k', fatherParentId: FATHER_ID, motherParentId: MOTHER_ID, name: '貓' }, NOON),
    ).toEqual({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED' });
  });
});
