// SHINUAN-VS-CORE-01｜領養流程狀態層單元測試（E2、E3、E7；AC-1、AC-5、AC-6、AC-7）。
import { describe, expect, it } from 'vitest';
import {
  HOME_ANIMATION_AFTER_ADOPTION,
  LEGAL_ACTIONS,
  FLOW_STEPS,
  createFixtureDataSource,
  createInitialFlowState,
  dispatchFlowAction,
  getLegalActions,
  getSelectableParentPairs,
  loadFixtureCoreDataSource,
  validatePetName,
  type AdoptionDataSource,
  type FlowAction,
  type FlowState,
} from '../src/index';
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../../game-core/src/index';
import { cloneFixture, readFixtureJson } from './support';

const fixture = readFixtureJson();
const source = createFixtureDataSource(fixture);
const FATHER = 'sys-exotic-m-cream-tabby';
const MOTHER = 'sys-exotic-f-tortoiseshell';

function run(src: AdoptionDataSource, state: FlowState, action: FlowAction): FlowState {
  const result = dispatchFlowAction(src, state, action);
  if (!result.ok) throw new Error(`unexpected failure: ${result.error.code} ${result.error.message}`);
  return result.state;
}

function reachStep(step: (typeof FLOW_STEPS)[number], src: AdoptionDataSource = source): FlowState {
  let s = createInitialFlowState(src);
  if (step === 'SELECT_PARENTS') return s;
  s = run(src, s, { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
  if (step === 'CONFIRM_PAIRING') return s;
  s = run(src, s, { type: 'CONFIRM_PAIRING' });
  if (step === 'LITTER_RESULT') return s;
  const firstKitten = s.litter!.kittens[0]!.kitten.kittenId;
  s = run(src, s, { type: 'VIEW_KITTEN', kittenId: firstKitten });
  if (step === 'VIEW_KITTEN') return s;
  s = run(src, s, { type: 'CHOOSE_KITTEN' });
  if (step === 'NAMING') return s;
  return run(src, s, { type: 'CONFIRM_NAME', name: '小橘' });
}

describe('主流程（合法轉移）', () => {
  it('選父母 → 確認配對 → 一胎結果 → 查看單隻 → 命名 → 已領養，Home 只播 idle', () => {
    let s = createInitialFlowState(source);
    expect(s.step).toBe('SELECT_PARENTS');
    expect(getSelectableParentPairs(source)).toEqual([
      { dataSource: 'FIXTURE-CORE', fatherParentId: FATHER, motherParentId: MOTHER },
    ]);

    s = run(source, s, { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
    expect(s.step).toBe('CONFIRM_PAIRING');
    expect(s.pairingPreview?.probability).toEqual(fixture.entries[0]!.pairingPreview);

    s = run(source, s, { type: 'CONFIRM_PAIRING' });
    expect(s.step).toBe('LITTER_RESULT');
    expect(s.litter?.litterSeed).toBe('vs-core-001');
    expect(s.litter?.litterSize).toBe(fixture.entries[0]!.litter.litterSize);

    const kittenId = s.litter!.kittens[1]!.kitten.kittenId;
    s = run(source, s, { type: 'VIEW_KITTEN', kittenId });
    expect(s.step).toBe('VIEW_KITTEN');
    expect(s.viewedKittenId).toBe(kittenId);

    s = run(source, s, { type: 'CHOOSE_KITTEN' });
    expect(s.step).toBe('NAMING');

    s = run(source, s, { type: 'CONFIRM_NAME', name: '小橘' });
    expect(s.step).toBe('ADOPTED');
    expect(s.adopted?.name).toBe('小橘');
    expect(s.adopted?.kitten.kitten.kittenId).toBe(kittenId);
    expect(s.adopted?.homeAnimation).toBe(HOME_ANIMATION_AFTER_ADOPTION);
    expect(HOME_ANIMATION_AFTER_ADOPTION).toBe('idle');
  });

  it('可指定 litterSeed；同 seed 取得與夾具逐胎相同的一胎（原樣轉述，不重抽）', () => {
    for (const entry of fixture.entries) {
      let s = run(source, createInitialFlowState(source), { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
      s = run(source, s, { type: 'CONFIRM_PAIRING', litterSeed: entry.seed });
      expect(s.litter?.kittens.map((k) => k.kitten)).toEqual(entry.litter.kittens);
      expect(s.litter?.kittens.map((k) => k.placeholderWarnings)).toEqual(entry.kittenWarnings.map((w) => w.warnings));
    }
  });

  it('各步驟 BACK 回到前一步並清除後續資料；一胎結果返回後可重新要求', () => {
    let s = reachStep('NAMING');
    s = run(source, s, { type: 'BACK' });
    expect(s.step).toBe('VIEW_KITTEN');
    expect(s.viewedKittenId).not.toBeNull();
    s = run(source, s, { type: 'BACK' });
    expect(s.step).toBe('LITTER_RESULT');
    expect(s.viewedKittenId).toBeNull();
    s = run(source, s, { type: 'BACK' });
    expect(s.step).toBe('CONFIRM_PAIRING');
    expect(s.litter).toBeNull();
    s = run(source, s, { type: 'CONFIRM_PAIRING', litterSeed: 'vs-core-007' });
    expect(s.litter?.litterSeed).toBe('vs-core-007');
    s = run(source, s, { type: 'BACK' });
    s = run(source, s, { type: 'BACK' });
    expect(s.step).toBe('SELECT_PARENTS');
    expect(s.parents).toBeNull();
    expect(s.pairingPreview).toBeNull();
  });

  it('查看單隻小貓時可改看同胎其他隻；已領養後 RESET 回到選父母', () => {
    let s = reachStep('VIEW_KITTEN');
    const other = s.litter!.kittens[2]!.kitten.kittenId;
    s = run(source, s, { type: 'VIEW_KITTEN', kittenId: other });
    expect(s.viewedKittenId).toBe(other);
    const adopted = reachStep('ADOPTED');
    const reset = run(source, adopted, { type: 'RESET' });
    expect(reset).toEqual(createInitialFlowState(source));
  });

  it('不可變：派發動作不修改輸入狀態', () => {
    const before = reachStep('SELECT_PARENTS');
    const snapshot = JSON.stringify(before);
    run(source, before, { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(Object.isFrozen(before)).toBe(true);
  });
});

describe('非法轉移（回傳明確錯誤，不丟例外，狀態不變）', () => {
  const allTypes: FlowAction[] = [
    { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER },
    { type: 'CONFIRM_PAIRING' },
    { type: 'VIEW_KITTEN', kittenId: 'x' },
    { type: 'CHOOSE_KITTEN' },
    { type: 'CONFIRM_NAME', name: '小橘' },
    { type: 'BACK' },
    { type: 'RESET' },
  ];

  it('每個狀態只接受 LEGAL_ACTIONS 內之動作，其餘 ILLEGAL_TRANSITION', () => {
    for (const step of FLOW_STEPS) {
      const state = reachStep(step);
      expect(getLegalActions(state)).toEqual(LEGAL_ACTIONS[step]);
      for (const action of allTypes) {
        const legal = LEGAL_ACTIONS[step].includes(action.type);
        let result: ReturnType<typeof dispatchFlowAction> | undefined;
        expect(() => {
          result = dispatchFlowAction(source, state, action);
        }).not.toThrow();
        if (!legal) {
          expect(result?.ok).toBe(false);
          if (result && !result.ok) {
            expect(result.error.code).toBe('ILLEGAL_TRANSITION');
            expect(result.error.message).toContain(action.type);
            expect(result.state).toBe(state);
          }
        }
      }
    }
  });

  it('SELECT_PARENTS 之後不能直接跳到命名或領養；已領養不能再命名', () => {
    const s = reachStep('SELECT_PARENTS');
    for (const action of [{ type: 'CHOOSE_KITTEN' }, { type: 'CONFIRM_NAME', name: '小橘' }, { type: 'BACK' }] as const) {
      const r = dispatchFlowAction(source, s, action);
      expect(r.ok).toBe(false);
    }
    const adopted = reachStep('ADOPTED');
    const again = dispatchFlowAction(source, adopted, { type: 'CONFIRM_NAME', name: '別的名字' });
    expect(again.ok).toBe(false);
    expect(again.state).toBe(adopted);
  });

  it('未知或格式錯誤之動作回 INVALID_ACTION，不丟例外', () => {
    const s = reachStep('SELECT_PARENTS');
    for (const bad of [null, undefined, 42, 'RESET', {}, { type: 'NOPE' }, { type: 7 }] as unknown[]) {
      const r = dispatchFlowAction(source, s, bad as FlowAction);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe('INVALID_ACTION');
    }
  });

  it('選不存在的父母配對、不存在的 seed 或不屬於本胎的小貓，回明確錯誤且狀態不變', () => {
    const s0 = reachStep('SELECT_PARENTS');
    const badPair = dispatchFlowAction(source, s0, { type: 'SELECT_PARENTS', fatherParentId: 'nope', motherParentId: MOTHER });
    expect(badPair.ok).toBe(false);
    if (!badPair.ok) expect(badPair.error.code).toBe('PARENT_PAIR_NOT_FOUND');
    const badTypes = dispatchFlowAction(source, s0, { type: 'SELECT_PARENTS', fatherParentId: 1 as unknown as string, motherParentId: MOTHER });
    if (!badTypes.ok) expect(badTypes.error.code).toBe('INVALID_ACTION');
    expect(badTypes.ok).toBe(false);

    const s1 = reachStep('CONFIRM_PAIRING');
    const badSeed = dispatchFlowAction(source, s1, { type: 'CONFIRM_PAIRING', litterSeed: 'vs-core-999' });
    expect(badSeed.ok).toBe(false);
    if (!badSeed.ok) {
      expect(badSeed.error.code).toBe('LITTER_SEED_NOT_FOUND');
      expect(badSeed.state).toBe(s1);
    }

    const s2 = reachStep('LITTER_RESULT');
    const badKitten = dispatchFlowAction(source, s2, { type: 'VIEW_KITTEN', kittenId: 'not-in-litter' });
    expect(badKitten.ok).toBe(false);
    if (!badKitten.ok) expect(badKitten.error.code).toBe('KITTEN_NOT_FOUND');
  });

  it('資料來源拋出例外時轉為 DATA_SOURCE_ERROR，不外洩例外', () => {
    const exploding: AdoptionDataSource = {
      ...source,
      getLitter: () => {
        throw new Error('boom');
      },
    };
    const s = reachStep('CONFIRM_PAIRING');
    const r = dispatchFlowAction(exploding, s, { type: 'CONFIRM_PAIRING' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('DATA_SOURCE_ERROR');
      expect(r.error.message).toBe('boom');
    }
  });
});

describe('命名長度邊界（沿用 game-core 1～12；以碼點計）', () => {
  it('沿用 game-core 常數', () => {
    expect(PET_NAME_MIN_LENGTH).toBe(1);
    expect(PET_NAME_MAX_LENGTH).toBe(12);
  });

  const cases: Array<[string, string, boolean]> = [
    ['0 字', '', false],
    ['1 字', '貓', true],
    ['12 字', '一二三四五六七八九十十一', true],
    ['13 字', '一二三四五六七八九十十一二', false],
    ['12 個 emoji', '😀'.repeat(12), true],
    ['13 個 emoji', '😀'.repeat(13), false],
    ['1 個 emoji', '🐱', true],
    ['11 字加 1 emoji（共 12 碼點）', `${'字'.repeat(11)}🐱`, true],
    ['12 字加 1 emoji（共 13 碼點）', `${'字'.repeat(12)}🐱`, false],
  ];

  for (const [label, name, valid] of cases) {
    it(`${label}：${valid ? '接受' : '拒絕'}`, () => {
      expect(validatePetName(name) === null).toBe(valid);
      const s = reachStep('NAMING');
      const r = dispatchFlowAction(source, s, { type: 'CONFIRM_NAME', name });
      expect(r.ok).toBe(valid);
      if (!r.ok) {
        expect(r.error.code).toBe('INVALID_NAME');
        expect(r.state).toBe(s);
        expect(r.state.step).toBe('NAMING');
      } else {
        expect(r.state.step).toBe('ADOPTED');
        expect(r.state.adopted?.name).toBe(name);
      }
    });
  }

  it('非字串名稱拒絕', () => {
    for (const bad of [null, undefined, 12, {}, ['a']] as unknown[]) {
      expect(validatePetName(bad)?.code).toBe('INVALID_NAME');
    }
  });
});

describe('資料來源標示（E7）', () => {
  it('每筆輸出都帶 FIXTURE-CORE 標示', () => {
    expect(source.dataSource).toBe('FIXTURE-CORE');
    for (const pair of source.listParentPairs()) expect(pair.dataSource).toBe('FIXTURE-CORE');
    const preview = source.getPairingPreview(FATHER, MOTHER);
    expect(preview.ok && preview.value.dataSource).toBe('FIXTURE-CORE');
    const litter = source.getLitter(FATHER, MOTHER, 'vs-core-003');
    expect(litter.ok).toBe(true);
    if (litter.ok) {
      expect(litter.value.dataSource).toBe('FIXTURE-CORE');
      for (const k of litter.value.kittens) expect(k.dataSource).toBe('FIXTURE-CORE');
    }
    const s = reachStep('ADOPTED');
    expect(s.dataSource).toBe('FIXTURE-CORE');
    expect(s.pairingPreview?.dataSource).toBe('FIXTURE-CORE');
    expect(s.litter?.dataSource).toBe('FIXTURE-CORE');
    expect(s.adopted?.kitten.dataSource).toBe('FIXTURE-CORE');
  });

  it('保留之 FIXTURE-STATIC 標示可被載入並原樣帶出；CORE-SIM 不被接受', () => {
    const asStatic = cloneFixture();
    asStatic['dataSource'] = 'FIXTURE-STATIC';
    const staticSource = loadFixtureCoreDataSource(asStatic);
    expect(staticSource.dataSource).toBe('FIXTURE-STATIC');
    const s = reachStep('LITTER_RESULT', staticSource);
    expect(s.dataSource).toBe('FIXTURE-STATIC');
    expect(s.litter?.kittens.every((k) => k.dataSource === 'FIXTURE-STATIC')).toBe(true);

    const coreSim = cloneFixture();
    coreSim['dataSource'] = 'CORE-SIM';
    expect(() => loadFixtureCoreDataSource(coreSim)).toThrow(/dataSource/);
  });
});

describe('空狀態', () => {
  const empty = cloneFixture();
  empty['entries'] = [];
  empty['metadata'].seedCount = 0;
  const emptySource = loadFixtureCoreDataSource(empty);

  it('資料來源沒有資料：沒有可選父母，選父母回 NO_PARENTS_AVAILABLE，狀態不變', () => {
    expect(getSelectableParentPairs(emptySource)).toEqual([]);
    const s = createInitialFlowState(emptySource);
    const r = dispatchFlowAction(emptySource, s, { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('NO_PARENTS_AVAILABLE');
      expect(r.state).toBe(s);
    }
    expect(emptySource.getPairingPreview(FATHER, MOTHER).ok).toBe(false);
    expect(emptySource.getLitter(FATHER, MOTHER).ok).toBe(false);
  });

  it('listParentPairs 拋錯時 getSelectableParentPairs 回空陣列而不丟例外', () => {
    const broken: AdoptionDataSource = {
      ...source,
      listParentPairs: () => {
        throw new Error('x');
      },
    };
    expect(getSelectableParentPairs(broken)).toEqual([]);
    const r = dispatchFlowAction(broken, createInitialFlowState(broken), { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('DATA_SOURCE_ERROR');
  });
});
