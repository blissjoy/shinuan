/**
 * Issue #152（D-01）：遺傳入口輸入欄位單次快照回歸測試。
 *
 * 涵蓋 generateCatGenetics（seed／rng）、generateKittenFromParents（seed／rng）、
 * generateLitterFromParents（litterSeed）：每個欄位只讀一次、getter 拋錯 fail-closed。
 */
import { describe, expect, it } from 'vitest';
import {
  GeneticsError,
  createSeededRandom,
  deriveKittenSeed,
  fnv1a32,
  generateCatGenetics,
  generateKittenFromParents,
  generateLitterFromParents,
} from '../src/index';
import { V1_CONFIG } from './helpers';
import { parent } from './individual-helpers';

const dad = parent('male', {}, 'domestic', 'dad-01');
const mom = parent('female', {}, 'domestic', 'mom-01');

/** 輪流回傳不同值的欄位，並計次。 */
function alternating(values: readonly [string, string]) {
  const state = { reads: 0 };
  return {
    state,
    get() {
      state.reads += 1;
      return state.reads % 2 === 1 ? values[0] : values[1];
    },
  };
}

function expectGeneticsError(fn: () => unknown, code: string, message: string): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(GeneticsError);
  expect((caught as GeneticsError).code).toBe(code);
  expect((caught as GeneticsError).message).toContain(message);
}

describe('generateCatGenetics 入口快照', () => {
  const base = { fatherBreed: 'domestic', motherBreed: 'domestic' } as const;

  it('seed 輪流不同值的 getter：只讀一次，且結果與一般物件輸入完全相等', () => {
    const alt = alternating(['accessor-alpha', 'accessor-beta']);
    const input = { ...base, get seed() { return alt.get(); } };
    const result = generateCatGenetics(V1_CONFIG, input);
    expect(alt.state.reads).toBe(1);
    expect(result.genetics.seed).toBe('accessor-alpha');
    expect(result.trace.seedUint32).toBe(fnv1a32(result.genetics.seed));
    expect(result).toEqual(generateCatGenetics(V1_CONFIG, { ...base, seed: 'accessor-alpha' }));
  });

  it('seed getter 拋錯：INVALID_SEED 且含原始訊息', () => {
    const input = { ...base, get seed(): string { throw new Error('seed-boom'); } };
    expectGeneticsError(() => generateCatGenetics(V1_CONFIG, input), 'INVALID_SEED', 'seed-boom');
  });

  it('rng 只讀一次，且使用第一次讀到的合法物件', () => {
    let reads = 0;
    const first = createSeededRandom('rng-first');
    const input = {
      ...base,
      seed: 'rng-seed',
      get rng() {
        reads += 1;
        return reads === 1 ? first : ({} as never);
      },
    };
    const result = generateCatGenetics(V1_CONFIG, input);
    expect(reads).toBe(1);
    expect(result).toEqual(generateCatGenetics(V1_CONFIG, { ...base, seed: 'rng-seed', rng: createSeededRandom('rng-first') }));
  });

  it('rng getter 拋錯：INVALID_RANDOM_VALUE 且含原始訊息', () => {
    const input = { ...base, seed: 's', get rng(): never { throw new Error('rng-boom'); } };
    expectGeneticsError(() => generateCatGenetics(V1_CONFIG, input), 'INVALID_RANDOM_VALUE', 'rng-boom');
  });

  it('rng getter 第一次即回傳非法值：INVALID_RANDOM_VALUE，且只讀一次', () => {
    let reads = 0;
    const input = {
      ...base,
      seed: 's',
      get rng() {
        reads += 1;
        return {} as never;
      },
    };
    expectGeneticsError(() => generateCatGenetics(V1_CONFIG, input), 'INVALID_RANDOM_VALUE', 'rng must provide a next() function.');
    expect(reads).toBe(1);
  });

  it.each([
    ['空字串', ''],
    ['非字串（數字）', 123],
  ])('seed getter 回傳%s：INVALID_SEED，且只讀一次', (_label, value) => {
    let reads = 0;
    const input = {
      ...base,
      get seed() {
        reads += 1;
        return value as never;
      },
    };
    expectGeneticsError(() => generateCatGenetics(V1_CONFIG, input), 'INVALID_SEED', 'seed must be a non-empty string.');
    expect(reads).toBe(1);
  });

  it('一般資料屬性輸入維持決定性（2 組 seed 重複生成一致）', () => {
    for (const seed of ['baseline-1', 'baseline-2']) {
      expect(generateCatGenetics(V1_CONFIG, { ...base, seed })).toEqual(generateCatGenetics(V1_CONFIG, { ...base, seed }));
    }
  });
});

describe('generateKittenFromParents 入口快照', () => {
  it('seed 輪流不同值的 getter：只讀一次，且結果與一般物件輸入完全相等', () => {
    const alt = alternating(['kitten-alpha', 'kitten-beta']);
    const input = { father: dad, mother: mom, get seed() { return alt.get(); } };
    const result = generateKittenFromParents(V1_CONFIG, input);
    expect(alt.state.reads).toBe(1);
    expect(result.genetics.seed).toBe('kitten-alpha');
    expect(result.trace.seedUint32).toBe(fnv1a32(result.genetics.seed));
    expect(result).toEqual(generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'kitten-alpha' }));
  });

  it('seed getter 拋錯：INVALID_SEED 且含原始訊息', () => {
    const input = { father: dad, mother: mom, get seed(): string { throw new Error('seed-boom'); } };
    expectGeneticsError(() => generateKittenFromParents(V1_CONFIG, input), 'INVALID_SEED', 'seed-boom');
  });

  it('rng 只讀一次，且使用第一次讀到的合法物件', () => {
    let reads = 0;
    const first = createSeededRandom('rng-first');
    const input = {
      father: dad,
      mother: mom,
      seed: 'rng-seed',
      get rng() {
        reads += 1;
        return reads === 1 ? first : ({} as never);
      },
    };
    const result = generateKittenFromParents(V1_CONFIG, input);
    expect(reads).toBe(1);
    expect(result).toEqual(
      generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'rng-seed', rng: createSeededRandom('rng-first') }),
    );
  });

  it('rng getter 拋錯：INVALID_RANDOM_VALUE 且含原始訊息', () => {
    const input = { father: dad, mother: mom, seed: 's', get rng(): never { throw new Error('rng-boom'); } };
    expectGeneticsError(() => generateKittenFromParents(V1_CONFIG, input), 'INVALID_RANDOM_VALUE', 'rng-boom');
  });

  it('rng getter 第一次即回傳非法值：INVALID_RANDOM_VALUE，且只讀一次', () => {
    let reads = 0;
    const input = {
      father: dad,
      mother: mom,
      seed: 's',
      get rng() {
        reads += 1;
        return {} as never;
      },
    };
    expectGeneticsError(() => generateKittenFromParents(V1_CONFIG, input), 'INVALID_RANDOM_VALUE', 'rng must provide a next() function.');
    expect(reads).toBe(1);
  });

  it.each([
    ['空字串', ''],
    ['非字串（數字）', 123],
  ])('seed getter 回傳%s：INVALID_SEED，且只讀一次', (_label, value) => {
    let reads = 0;
    const input = {
      father: dad,
      mother: mom,
      get seed() {
        reads += 1;
        return value as never;
      },
    };
    expectGeneticsError(() => generateKittenFromParents(V1_CONFIG, input), 'INVALID_SEED', 'seed must be a non-empty string.');
    expect(reads).toBe(1);
  });

  it('一般資料屬性輸入維持決定性（2 組 seed 重複生成一致）', () => {
    for (const seed of ['baseline-1', 'baseline-2']) {
      expect(generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed })).toEqual(
        generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed }),
      );
    }
  });
});

describe('generateLitterFromParents 入口快照', () => {
  it('litterSeed 輪流不同值的 getter：只讀一次，欄位、litterSize 與各 kitten seed 皆一致', () => {
    const alt = alternating(['litter-alpha', 'litter-beta']);
    const input = { father: dad, mother: mom, get litterSeed() { return alt.get(); } };
    const litter = generateLitterFromParents(V1_CONFIG, input);
    expect(alt.state.reads).toBe(1);
    expect(litter.litterSeed).toBe('litter-alpha');
    litter.kittens.forEach((kitten, i) => {
      expect(kitten.genetics.seed).toBe(deriveKittenSeed('litter-alpha', i));
    });
    const reference = generateLitterFromParents(V1_CONFIG, { father: dad, mother: mom, litterSeed: 'litter-alpha' });
    expect(litter.litterSize).toBe(reference.litterSize);
    expect(litter).toEqual(reference);
  });

  it('litterSeed getter 拋錯：INVALID_SEED 且含原始訊息', () => {
    const input = { father: dad, mother: mom, get litterSeed(): string { throw new Error('litter-boom'); } };
    expectGeneticsError(() => generateLitterFromParents(V1_CONFIG, input), 'INVALID_SEED', 'litter-boom');
  });

  it('litterSeed getter 回傳空字串：INVALID_SEED，且只讀一次', () => {
    let reads = 0;
    const input = {
      father: dad,
      mother: mom,
      get litterSeed() {
        reads += 1;
        return '';
      },
    };
    expectGeneticsError(() => generateLitterFromParents(V1_CONFIG, input), 'INVALID_SEED', 'litterSeed must be a non-empty string.');
    expect(reads).toBe(1);
  });

  it('一般資料屬性輸入維持決定性（2 組 litterSeed 重複生成一致）', () => {
    for (const litterSeed of ['baseline-1', 'baseline-2']) {
      expect(generateLitterFromParents(V1_CONFIG, { father: dad, mother: mom, litterSeed })).toEqual(
        generateLitterFromParents(V1_CONFIG, { father: dad, mother: mom, litterSeed }),
      );
    }
  });
});

describe('入口快照：錯誤訊息擷取本身不得外拋（Issue #152 B-1）', () => {
  const FALLBACK = 'unreadable error';

  class ThrowingMessageError extends Error {
    override get message(): string {
      throw new Error('message-boom');
    }
  }

  class NonStringMessageError extends Error {
    override get message(): string {
      return {
        [Symbol.toPrimitive]() {
          throw new Error('message-toPrimitive-boom');
        },
      } as unknown as string;
    }
  }

  const throwables: ReadonlyArray<readonly [string, () => unknown]> = [
    [
      'message getter 回傳 Symbol.toPrimitive 會拋錯物件的 Error（instanceof Error）',
      () => new NonStringMessageError(),
    ],
    [
      'Symbol.toPrimitive 會拋錯的物件',
      () => ({
        [Symbol.toPrimitive]() {
          throw new Error('toPrimitive-boom');
        },
      }),
    ],
    [
      'toString 會拋錯的物件',
      () => ({
        toString() {
          throw new Error('toString-boom');
        },
      }),
    ],
    [
      'message getter 會拋錯的 Error-like（instanceof Error）',
      () => new ThrowingMessageError(),
    ],
  ];

  const entries: ReadonlyArray<readonly [string, string, string, (thrown: () => unknown) => unknown]> = [
    [
      'generateCatGenetics.seed',
      'INVALID_SEED',
      'seed',
      (thrown) =>
        generateCatGenetics(V1_CONFIG, {
          fatherBreed: 'domestic',
          motherBreed: 'domestic',
          get seed(): string {
            throw thrown();
          },
        }),
    ],
    [
      'generateCatGenetics.rng',
      'INVALID_RANDOM_VALUE',
      'rng',
      (thrown) =>
        generateCatGenetics(V1_CONFIG, {
          fatherBreed: 'domestic',
          motherBreed: 'domestic',
          seed: 's',
          get rng(): never {
            throw thrown();
          },
        }),
    ],
    [
      'generateKittenFromParents.seed',
      'INVALID_SEED',
      'seed',
      (thrown) =>
        generateKittenFromParents(V1_CONFIG, {
          father: dad,
          mother: mom,
          get seed(): string {
            throw thrown();
          },
        }),
    ],
    [
      'generateKittenFromParents.rng',
      'INVALID_RANDOM_VALUE',
      'rng',
      (thrown) =>
        generateKittenFromParents(V1_CONFIG, {
          father: dad,
          mother: mom,
          seed: 's',
          get rng(): never {
            throw thrown();
          },
        }),
    ],
    [
      'generateLitterFromParents.litterSeed',
      'INVALID_SEED',
      'litterSeed',
      (thrown) =>
        generateLitterFromParents(V1_CONFIG, {
          father: dad,
          mother: mom,
          get litterSeed(): string {
            throw thrown();
          },
        }),
    ],
  ];

  for (const [entry, code, field, run] of entries) {
    for (const [label, thrown] of throwables) {
      it(`${entry} getter 拋出${label}：GeneticsError(${code})，訊息為固定 fallback`, () => {
        let caught: unknown;
        try {
          run(thrown);
        } catch (error) {
          caught = error;
        }
        expect(caught).toBeInstanceOf(GeneticsError);
        expect((caught as GeneticsError).code).toBe(code);
        expect((caught as GeneticsError).message).toBe(`Failed to read ${field}: ${FALLBACK}`);
      });
    }
  }
});
