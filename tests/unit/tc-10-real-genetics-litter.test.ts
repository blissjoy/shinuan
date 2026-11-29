/**
 * TC-10：個體父母真實遺傳模型、一胎 3～5 隻、彩蛋與 R1 防盲抽
 * （Master PRD v2.1.31 §8.E.2 TC-10；S1-04 設計 §6；派工包 §2.2 第 5 點、AC3）。
 *
 * 9 個孟德爾基因座（1 個 X 染色體 `O/o` ＋ 8 個常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`、`L/l`，
 * 即 8 毛色＋1 毛長）＋ 1 個對稱多基因 `irisPigment`（0 | 1 | 2）。
 *
 * - 父母池斷言只驗證通用不變量，不寫死任何父母名字、隻數或花色名單；
 * - 遺傳核心案例以合成父母（全顯性預設＋覆寫）構造，統計一律使用固定確定性種子序列（零偶發抖動）。
 */
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BREED_IDS,
  COAT_AUTOSOMAL_LOCI,
  PET_GENDERS,
  RARE_MUTATION_TRAITS,
  type AppearanceLayers,
  type BreedId,
  type CoatGenotype,
  type PetGender,
  type PresetParentCat,
  type ValidatedGameConfig,
} from '../../packages/contracts/src/index';
import { PRESET_PARENTS_FILE, loadGameConfig, validatePresetParentsConfig } from '../../packages/config-loader/src/index';
import {
  DAILY_FREE_LITTER_LIMIT,
  calculateAdoptionSlotPolicy,
  calculatePairingPreviewProbability,
  confirmLitterAdoption,
  createInitialDailyLimits,
  createSeededRandom,
  ensureAccountMeta,
  generateKittenFromParents,
  generateLitterFromParents,
  getDailyLitterStatus,
  inheritCoatGenotype,
  requestDailyLitter,
  resolveNoseAndPawPadColors,
  type KittenFromParentsResult,
  type LitterAdoptionState,
} from '../../packages/game-core/src/index';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url));
const TOL = 0.05;

let config: ValidatedGameConfig;
let presetParents: readonly PresetParentCat[];

beforeAll(async () => {
  const loaded = await loadGameConfig({ contentDir: CONTENT_DIR, includePresetParents: true });
  if (!loaded.ok) throw new Error(`content config failed validation: ${JSON.stringify(loaded.errors)}`);
  config = loaded.config;
  presetParents = loaded.config.presetParents!.parents;
});

// ---------------------------------------------------------------------------
// 合成父母
// ---------------------------------------------------------------------------

const BASE_GENOTYPE = {
  black: ['B', 'B'],
  dilute: ['D', 'D'],
  agouti: ['a', 'a'],
  colorpoint: ['C', 'C'],
  whiteSpotting: ['s', 's'],
  dominantWhite: ['w', 'w'],
  silverInhibitor: ['i', 'i'],
  coatLength: ['L', 'L'],
  irisPigment: 1,
};
const LAYERS: AppearanceLayers = {
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'amber',
  coatPattern: 'solid',
  tail: 'long_straight',
  body: 'normal',
};

function cat(gender: PetGender, overrides: Record<string, unknown> = {}, breedId: BreedId = 'domestic'): PresetParentCat {
  return {
    parentId: `tc10-${gender}-${breedId}`,
    name: `tc10-${gender}`,
    breedId,
    gender,
    sourceType: 'system',
    portraitAssetId: null,
    appearanceLayers: LAYERS,
    coatGenotype: { orange: gender === 'male' ? ['o'] : ['o', 'o'], ...BASE_GENOTYPE, ...overrides } as unknown as CoatGenotype,
  };
}

function kittens(father: PresetParentCat, mother: PresetParentCat, n: number, prefix: string): KittenFromParentsResult[] {
  return Array.from({ length: n }, (_, i) => generateKittenFromParents(config, { father, mother, seed: `${prefix}-${i}` }));
}

function ratio<T>(items: readonly T[], pred: (item: T) => boolean): number {
  return items.filter(pred).length / items.length;
}

function expectWithin(actual: number, expected: number, tolerance: number, label: string): void {
  expect(
    Math.abs(actual - expected) <= tolerance + 1e-12,
    `${label}: actual ${(actual * 100).toFixed(2)}% vs expected ${(expected * 100).toFixed(2)}% ± ${(tolerance * 100).toFixed(2)}%`,
  ).toBe(true);
}

const isPair = (pair: readonly string[], a: string, b: string) => pair[0] === a && pair[1] === b;
const genotypeOf = (k: KittenFromParentsResult) => k.genetics.coatGenotype!;

/** 每筆小貓之鼻頭／肉球必須 100% 吻合基因型確定性推導，且基因型具 9 個孟德爾基因座＋irisPigment。 */
function expectDeterministicFeatures(list: readonly KittenFromParentsResult[]): void {
  for (const k of list) {
    const g = genotypeOf(k);
    expect(Object.keys(g).sort()).toEqual(['irisPigment', 'orange', ...COAT_AUTOSOMAL_LOCI].sort());
    const expected = resolveNoseAndPawPadColors(g);
    expect(k.genetics.noseColor).toEqual(expected.noseColor);
    expect(k.genetics.pawPadColor).toEqual(expected.pawPadColor);
  }
}

// ---------------------------------------------------------------------------
// 1. preset-parents.v1.json 通用不變量（與名單解耦）
// ---------------------------------------------------------------------------

describe('TC-10 preset-parents.v1.json 通用不變量', () => {
  it('6 品種皆含公／母、parentId 唯一、公貓無三花／玳瑁、無稀有突變、無相容規則衝突', () => {
    expect(validatePresetParentsConfig(config.presetParents, config.appearanceCompatibility).ok).toBe(true);
    expect(new Set(presetParents.map((p) => p.parentId)).size).toBe(presetParents.length);
    for (const breed of BREED_IDS) {
      for (const gender of PET_GENDERS) {
        expect(presetParents.some((p) => p.breedId === breed && p.gender === gender), `${breed}/${gender}`).toBe(true);
      }
    }
    for (const p of presetParents) {
      if (p.gender === 'male') {
        expect(p.coatGenotype.orange).toHaveLength(1);
        expect(['calico', 'tortoiseshell']).not.toContain(p.appearanceLayers.coatPattern);
      } else {
        expect(p.coatGenotype.orange).toHaveLength(2);
      }
      for (const [layer, rare] of Object.entries(RARE_MUTATION_TRAITS)) {
        expect((p.appearanceLayers as unknown as Record<string, string>)[layer]).not.toBe(rare);
      }
      for (const rule of config.appearanceCompatibility.rules) {
        const keys = Object.keys(rule.when) as (keyof AppearanceLayers)[];
        expect(keys.every((k) => p.appearanceLayers[k] === rule.when[k]), `${p.parentId} × ${rule.id}`).toBe(false);
      }
    }
    expect(PRESET_PARENTS_FILE).toBe('genetics/preset-parents.v1.json');
  });

  it('所有合法父母配對皆可產生一胎，且配對預覽百分比恆加總 100', () => {
    const fathers = presetParents.filter((p) => p.gender === 'male');
    const mothers = presetParents.filter((p) => p.gender === 'female');
    for (const f of fathers) {
      for (const m of mothers) {
        const preview = calculatePairingPreviewProbability(f, m);
        const sum = preview.sameFamily
          ? preview.likeBothPct + preview.surprisePct
          : preview.likeFatherPct + preview.likeMotherPct + preview.surprisePct;
        expect(sum, `${f.parentId} × ${m.parentId}`).toBe(100);
        const litter = generateLitterFromParents(config, { father: f, mother: m, litterSeed: `tc10-all-${f.parentId}-${m.parentId}` });
        expect([3, 4, 5]).toContain(litter.kittens.length);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 2. 一胎隻數與性別（1,000 組獨立固定種子）
// ---------------------------------------------------------------------------

describe('TC-10 一胎 3～5 隻 30% / 40% / 30% 與性別 50% / 50%', () => {
  it('1,000 胎隻數分布與同胎小貓性別分布', () => {
    const father = presetParents.find((p) => p.gender === 'male')!;
    const mother = presetParents.find((p) => p.gender === 'female')!;
    const litters = Array.from({ length: 1000 }, (_, i) =>
      generateLitterFromParents(config, { father, mother, litterSeed: `tc10-litter-${i}` }),
    );
    expectWithin(ratio(litters, (l) => l.litterSize === 3), 0.3, TOL, '3 隻');
    expectWithin(ratio(litters, (l) => l.litterSize === 4), 0.4, TOL, '4 隻');
    expectWithin(ratio(litters, (l) => l.litterSize === 5), 0.3, TOL, '5 隻');
    for (const l of litters) {
      l.kittens.forEach((k, i) => expect(k.kittenId).toBe(`${l.litterSeed}#kitten-${i}`));
    }
    const all = litters.flatMap((l) => l.kittens);
    expectWithin(ratio(all, (k) => k.genetics.gender === 'male'), 0.5, TOL, '公');
    expectWithin(ratio(all, (k) => k.genetics.gender === 'female'), 0.5, TOL, '母');
    for (const k of all) {
      expect(k.genetics.fatherPetId).toBe(father.parentId);
      expect(k.genetics.motherPetId).toBe(mother.parentId);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. 孟德爾毛色、毛長與鼻頭／肉球
// ---------------------------------------------------------------------------

describe('TC-10 真實孟德爾毛色與毛長', () => {
  it('三花母（O/o）生出之正常公貓拆色 50% 橘系 / 50% 非橘系', () => {
    const list = kittens(cat('male'), cat('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] }), 2400, 'tc10-calico-mom');
    const normalMales = list.filter((k) => k.genetics.gender === 'male' && !k.trace.xxyTriggered);
    expect(normalMales.length).toBeGreaterThan(1000);
    for (const k of normalMales) expect(genotypeOf(k).orange).toHaveLength(1);
    expectWithin(ratio(normalMales, (k) => genotypeOf(k).orange[0] === 'O'), 0.5, TOL, '橘系公');
    expectWithin(ratio(normalMales, (k) => genotypeOf(k).orange[0] === 'o'), 0.5, TOL, '非橘系公');
    expectDeterministicFeatures(list);
  });

  it('雙純合稀釋 dd × dd → 100% 稀釋色', () => {
    const list = kittens(cat('male', { dilute: ['d', 'd'] }), cat('female', { dilute: ['d', 'd'], orange: ['O', 'o'] }), 600, 'tc10-dd');
    const dilutedKeys = new Set(['blue', 'blue_tabby', 'smoke_blue', 'cream', 'calico_blue_cream', 'tortoiseshell_blue_cream', 'lilac', 'colorpoint_blue']);
    for (const k of list) {
      expect(isPair(genotypeOf(k).dilute, 'd', 'd')).toBe(true);
      expect(dilutedKeys.has(k.trace.coatColorKey), k.trace.coatColorKey).toBe(true);
    }
  });

  it('重點色 CC × cscs 0% / Ccs × cscs 50% / cscs × cscs 100%', () => {
    // 重點色表現：cs/cs 基因型 ⇔ 重點色毛色鍵（無 W 遮罩時；不受星空花紋覆寫影響）
    const point = (k: KittenFromParentsResult) => {
      const expressed = isPair(genotypeOf(k).colorpoint, 'cs', 'cs');
      expect(k.trace.coatColorKey.startsWith('colorpoint_')).toBe(expressed);
      return expressed;
    };
    const cc = kittens(cat('male', { colorpoint: ['C', 'C'] }), cat('female', { colorpoint: ['cs', 'cs'] }), 1000, 'tc10-cp-0');
    const hetero = kittens(cat('male', { colorpoint: ['C', 'cs'] }), cat('female', { colorpoint: ['cs', 'cs'] }), 1000, 'tc10-cp-50');
    const homo = kittens(cat('male', { colorpoint: ['cs', 'cs'] }), cat('female', { colorpoint: ['cs', 'cs'] }), 1000, 'tc10-cp-100');
    expect(ratio(cc, point)).toBe(0);
    expectWithin(ratio(hetero, point), 0.5, TOL, 'Ccs × cscs');
    expect(ratio(homo, point)).toBe(1);
    for (const k of homo) {
      expect(k.trace.coatColorKey).toBe('colorpoint_seal');
      if (k.trace.rawLayers.coatPattern !== 'starry_rare') expect(k.genetics.appearance.coatPattern).toBe('colorpoint');
    }
  });

  it('毛長 ll × ll 100% 長毛且一般長尾為 fluffy_plume；Ll × Ll 長毛 25%', () => {
    const long = kittens(cat('male', { coatLength: ['l', 'l'] }), cat('female', { coatLength: ['l', 'l'] }), 1000, 'tc10-ll');
    for (const k of long) {
      expect(k.genetics.coatLength).toBe('long');
      const tail = k.genetics.appearance.tail;
      if (tail !== 'short_bobtail' && tail !== 'kinked_kirin') expect(tail).toBe('fluffy_plume');
    }
    expect(long.some((k) => k.genetics.appearance.tail === 'fluffy_plume')).toBe(true);
    const mixed = kittens(cat('male', { coatLength: ['L', 'l'] }), cat('female', { coatLength: ['l', 'L'] }), 2000, 'tc10-Ll');
    expectWithin(ratio(mixed, (k) => k.genetics.coatLength === 'long'), 0.25, TOL, 'Ll × Ll 長毛');
    for (const k of mixed) {
      const tail = k.genetics.appearance.tail;
      if (k.genetics.coatLength === 'short' && tail !== 'short_bobtail' && tail !== 'kinked_kirin') expect(tail).toBe('long_straight');
    }
  });

  it('鼻頭與肉球 100% 吻合基因型確定性對照（含橘白 O + S/- 為磚紅鼻＋粉肉球）', () => {
    const orangeWhite = kittens(
      cat('male', { orange: ['O'], whiteSpotting: ['S', 'S'] }),
      cat('female', { orange: ['O', 'O'], whiteSpotting: ['S', 'S'] }),
      300,
      'tc10-orange-white',
    );
    for (const k of orangeWhite) {
      expect(k.genetics.appearance.coatPattern === 'bicolor_tuxedo' || k.trace.rawLayers.coatPattern === 'starry_rare').toBe(true);
      expect(k.genetics.noseColor).toEqual({ id: 'brick_pink', hex: '#E89993', secondaryHex: null });
      expect(k.genetics.pawPadColor).toEqual({ id: 'pink', hex: '#F2A7B5', secondaryHex: null });
    }
    const mixed = kittens(
      cat('male', { whiteSpotting: ['S', 's'], dilute: ['D', 'd'], colorpoint: ['C', 'cs'], dominantWhite: ['W', 'w'] }),
      cat('female', { orange: ['O', 'o'], black: ['B', 'b'], agouti: ['A', 'a'], colorpoint: ['C', 'cs'], dilute: ['D', 'd'] }),
      1500,
      'tc10-features',
    );
    expectDeterministicFeatures(mixed);
    expect(new Set(mixed.map((k) => k.genetics.noseColor!.id)).size).toBeGreaterThan(5);
  });
});

// ---------------------------------------------------------------------------
// 4. E1 罕見公三花／公玳瑁 XXY 彩蛋（P1-05 條件式公貓抽樣，N = 5,000）
// ---------------------------------------------------------------------------

describe('TC-10 E1 2% XXY 條件式公貓抽樣', () => {
  it('非橘父 × 橘母：固定種子 tc10-xxy-sample-${i}（i = 0..4999）直接進入公貓分支，觸發率落於 1.3% ~ 2.7%', () => {
    const father = cat('male');
    const mother = cat('female', { orange: ['O', 'O'] });
    let triggered = 0;
    for (let i = 0; i < 5000; i += 1) {
      const r = inheritCoatGenotype(father, mother, createSeededRandom(`tc10-xxy-sample-${i}`), { forceGender: 'male' });
      expect(r.gender).toBe('male');
      expect(r.xxyEligible).toBe(true);
      if (r.xxyTriggered) {
        triggered += 1;
        expect(r.genotype.orange).toEqual(['O', 'o']);
      } else {
        expect(r.genotype.orange).toEqual(['O']);
      }
    }
    const rate = triggered / 5000;
    expect(rate, `XXY rate ${(rate * 100).toFixed(2)}%`).toBeGreaterThanOrEqual(0.013);
    expect(rate, `XXY rate ${(rate * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.027);
  });

  it('三花母同樣具雙色條件；純 O × O、純 o × o 無雙色來源 0% 觸發', () => {
    let calicoTriggered = 0;
    for (let i = 0; i < 5000; i += 1) {
      const r = inheritCoatGenotype(cat('male', { orange: ['O'] }), cat('female', { orange: ['O', 'o'] }), createSeededRandom(`tc10-xxy-sample-${i}`), {
        forceGender: 'male',
      });
      if (r.xxyTriggered) calicoTriggered += 1;
    }
    expect(calicoTriggered / 5000).toBeGreaterThanOrEqual(0.013);
    expect(calicoTriggered / 5000).toBeLessThanOrEqual(0.027);
    for (const [f, m] of [
      [cat('male', { orange: ['O'] }), cat('female', { orange: ['O', 'O'] })],
      [cat('male'), cat('female')],
    ] as const) {
      for (let i = 0; i < 2000; i += 1) {
        const r = inheritCoatGenotype(f, m, createSeededRandom(`tc10-xxy-none-${i}`), { forceGender: 'male' });
        expect(r.xxyEligible).toBe(false);
        expect(r.xxyTriggered).toBe(false);
      }
    }
  });

  it('XXY 公貓輸出對應 easterEggs 標記（帶白斑 → rare_male_calico；無白 → rare_male_tortoiseshell），其餘為空陣列', () => {
    const list = kittens(cat('male'), cat('female', { orange: ['O', 'O'], whiteSpotting: ['S', 's'] }), 6000, 'tc10-egg');
    const eggs = list.filter((k) => k.trace.xxyTriggered);
    expect(eggs.length).toBeGreaterThan(0);
    for (const k of list) {
      if (k.trace.xxyTriggered) {
        expect(k.genetics.gender).toBe('male');
        expect(genotypeOf(k).orange).toEqual(['O', 'o']);
        const spotted = genotypeOf(k).whiteSpotting.includes('S');
        expect(k.genetics.easterEggs).toEqual([spotted ? 'rare_male_calico' : 'rare_male_tortoiseshell']);
        expect(k.geneticsSummaryTags).toContain(spotted ? 'rare_male_calico_easter_egg' : 'rare_male_tortoiseshell_easter_egg');
      } else {
        expect(k.genetics.easterEggs).toEqual([]);
      }
    }
    expect(new Set(eggs.map((k) => k.genetics.easterEggs![0])).size).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// 5. 真實眼色
// ---------------------------------------------------------------------------

describe('TC-10 真實眼色遺傳', () => {
  it('cs/cs 非純白 100% sapphire', () => {
    const list = kittens(cat('male', { colorpoint: ['cs', 'cs'], irisPigment: 2 }), cat('female', { colorpoint: ['cs', 'cs'], irisPigment: 0 }), 1000, 'tc10-eye-cp');
    expect(list.every((k) => k.genetics.appearance.pupilColor === 'sapphire')).toBe(true);
  });

  it('W/- 35% sapphire / 15% heterochromia_blue_gold（± 5%）', () => {
    const list = kittens(cat('male', { dominantWhite: ['W', 'W'] }), cat('female', { dominantWhite: ['W', 'W'] }), 2000, 'tc10-eye-w');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'sapphire'), 0.35, TOL, 'W sapphire');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'heterochromia_blue_gold'), 0.15, TOL, 'W heterochromia');
  });

  it('S/- 非白非重點 5% sapphire / 5% heterochromia_blue_gold（± 3%）', () => {
    const list = kittens(cat('male', { whiteSpotting: ['S', 'S'] }), cat('female', { whiteSpotting: ['S', 'S'] }), 2000, 'tc10-eye-s');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'sapphire'), 0.05, 0.03, 'S sapphire');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'heterochromia_blue_gold'), 0.05, 0.03, 'S heterochromia');
  });

  it('一般無白貓 w/w + C/- + s/s：0% 藍眼、0% 異色瞳（即使品種池預設 sapphire）；(0,2) 光譜 25% / 50% / 25%', () => {
    const list = kittens(
      cat('male', { irisPigment: 0 }, 'ragdoll'),
      cat('female', { irisPigment: 2, colorpoint: ['C', 'cs'] }, 'ragdoll'),
      2000,
      'tc10-eye-plain',
    );
    expect(list.some((k) => k.trace.rawLayers.pupilColor === 'sapphire')).toBe(true);
    expect(ratio(list, (k) => k.genetics.appearance.pupilColor === 'sapphire')).toBe(0);
    expect(ratio(list, (k) => k.genetics.appearance.pupilColor === 'heterochromia_blue_gold')).toBe(0);
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'emerald'), 0.25, TOL, 'emerald');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'amber'), 0.5, TOL, 'amber');
    expectWithin(ratio(list, (k) => k.genetics.appearance.pupilColor === 'copper'), 0.25, TOL, 'copper');
  });
});

// ---------------------------------------------------------------------------
// 6. 骨架真實遺傳校正
// ---------------------------------------------------------------------------

describe('TC-10 骨架校正', () => {
  it('雙曼赤肯個體模式 66.7% short_legs / 33.3% normal（± 5%）', () => {
    const list = kittens(cat('male', {}, 'munchkin'), cat('female', {}, 'munchkin'), 2000, 'tc10-munchkin');
    expectWithin(ratio(list, (k) => k.genetics.appearance.body === 'short_legs'), 2 / 3, TOL, 'short_legs');
    expectWithin(ratio(list, (k) => k.genetics.appearance.body === 'normal'), 1 / 3, TOL, 'normal');
  });

  it('非曼赤肯／非加菲雙親 0% 憑空產生 short_legs 或 flat_face', () => {
    const breeds: BreedId[] = ['domestic', 'ragdoll', 'british_shorthair', 'maine_coon'];
    for (const fb of breeds) {
      for (const mb of breeds) {
        const list = kittens(cat('male', {}, fb), cat('female', {}, mb), 400, `tc10-skeleton-${fb}-${mb}`);
        for (const k of list) {
          expect(k.trace.rawLayers.body, `${fb}×${mb}`).not.toBe('short_legs');
          expect(k.trace.rawLayers.head, `${fb}×${mb}`).not.toBe('flat_face');
          expect(k.genetics.appearance.body).not.toBe('short_legs');
          expect(k.genetics.appearance.head).not.toBe('flat_face');
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 7. 配對毛色機率精確預覽
// ---------------------------------------------------------------------------

describe('TC-10 calculatePairingPreviewProbability', () => {
  it('範例 A（Dd × dd → 50 / 50 / 0）與範例 B（海豹重點 × 奶油虎斑 → 0 / 0 / 100）', () => {
    expect(calculatePairingPreviewProbability(cat('male', { dilute: ['D', 'd'] }), cat('female', { dilute: ['d', 'd'] }))).toEqual({
      sameFamily: false,
      likeFatherPct: 50,
      likeMotherPct: 50,
      surprisePct: 0,
    });
    expect(
      calculatePairingPreviewProbability(
        cat('male', { colorpoint: ['cs', 'cs'] }),
        cat('female', { orange: ['O', 'O'], dilute: ['d', 'd'], colorpoint: ['C', 'cs'] }),
      ),
    ).toEqual({ sameFamily: false, likeFatherPct: 0, likeMotherPct: 0, surprisePct: 100 });
  });

  it('同色系合併輸出且加總 100', () => {
    const p = calculatePairingPreviewProbability(cat('male', { colorpoint: ['C', 'cs'] }), cat('female', { colorpoint: ['C', 'cs'] }));
    expect(p).toEqual({ sameFamily: true, likeBothPct: 75, surprisePct: 25 });
  });
});

// ---------------------------------------------------------------------------
// 8. 領養預覽遮罩、R1 防盲抽與帳號名額
// ---------------------------------------------------------------------------

describe('TC-10 領養預覽遮罩', () => {
  it('AdoptionKittenPreview 僅輸出 hasHiddenQuirks，不含 quirks 陣列或數量', () => {
    const father = presetParents.find((p) => p.gender === 'male')!;
    const mother = presetParents.find((p) => p.gender === 'female')!;
    let withQuirks = 0;
    for (let i = 0; i < 50; i += 1) {
      const litter = generateLitterFromParents(config, { father, mother, litterSeed: `tc10-mask-${i}` });
      expect(JSON.stringify(litter)).not.toContain('"quirks"');
      for (const k of litter.kittens) {
        expect('quirks' in k).toBe(false);
        expect(typeof k.hasHiddenQuirks).toBe('boolean');
        const full = generateKittenFromParents(config, { father, mother, seed: k.kittenId });
        expect(k.hasHiddenQuirks).toBe(full.quirks.length > 0);
        if (k.hasHiddenQuirks) withQuirks += 1;
      }
    }
    expect(withQuirks).toBeGreaterThan(0);
  });
});

describe('TC-10 R1 每日 3 胎、跨日重置、回撥不重置、保底領養與 AdoptionSlotPolicy', () => {
  const TZ = 480;
  const HOUR = 3_600_000;
  const T0 = Date.UTC(2026, 10, 29, 2, 0, 0); // 台北 2026-11-29 10:00

  it('完整狀態機流程', () => {
    const father = presetParents.find((p) => p.gender === 'male')!;
    const mother = presetParents.find((p) => p.gender === 'female')!;
    const ask = (state: LitterAdoptionState, litterSeed: string, now: number, abandon = true) =>
      requestDailyLitter(config, state, { father, mother, litterSeed, nowTimestamp: now, timezoneOffsetMinutes: TZ, abandonCurrentLitter: abandon });

    let state: LitterAdoptionState = { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null };
    expect(state.dailyLimits).toMatchObject({ littersGeneratedToday: 0, lastLitterGeneratedAt: null });
    for (let n = 1; n <= DAILY_FREE_LITTER_LIMIT; n += 1) {
      const r = ask(state, `tc10-r1-${n}`, T0 + n * 1000);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      state = r.state;
      expect(state.dailyLimits.littersGeneratedToday).toBe(n);
    }
    // 第 4 胎鎖定，保留第 3 胎
    const fourth = ask(state, 'tc10-r1-4', T0 + 9000);
    expect(fourth).toMatchObject({ ok: false, reason: 'DAILY_LITTER_LIMIT_REACHED' });
    expect(state.activePendingLitter?.litterSeed).toBe('tc10-r1-3');
    // 重啟還原（序列化往返）同一當胎不重算
    const restarted = JSON.parse(JSON.stringify(state)) as LitterAdoptionState;
    const replay = ask(restarted, 'tc10-r1-3', T0 + 10_000, false);
    expect(replay.ok && replay.reused).toBe(true);
    if (replay.ok) expect(replay.state.dailyLimits.littersGeneratedToday).toBe(3);
    // 時鐘回撥：拒絕且不重置
    const rollback = ask(state, 'tc10-r1-rollback', T0 - 24 * HOUR);
    expect(rollback).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!rollback.ok) expect(rollback.state.dailyLimits.littersGeneratedToday).toBe(3);
    // 用完第 3 胎仍可領養最後一胎
    const kittenId = state.activePendingLitter!.kittens[0]!.kittenId;
    const adopted = confirmLitterAdoption(config, state, { kittenIds: [kittenId], presetParents });
    expect(adopted.ok).toBe(true);
    if (!adopted.ok) return;
    expect(adopted.slotPolicy).toMatchObject({ totalAllowedPets: 1, ownedPetCount: 1, remainingSlots: 0 });
    // 跨本地午夜：重置胎數並保留 lastLitterGeneratedAt
    const nextDay = ask(adopted.state, 'tc10-r1-day2', T0 + 24 * HOUR, false);
    expect(nextDay.ok).toBe(true);
    if (nextDay.ok) {
      expect(nextDay.state.dailyLimits).toMatchObject({ localDate: '2026-11-30', littersGeneratedToday: 1, lastLitterGeneratedAt: T0 + 24 * HOUR });
      // 帳號名額已滿：同胎再領養被拒
      const full = confirmLitterAdoption(config, nextDay.state, { kittenIds: [nextDay.litter.kittens[0]!.kittenId], presetParents });
      expect(full).toMatchObject({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED' });
    }
  });

  it('N-01：相同 litterSeed 於時鐘回撥與跨日情境之邊界', () => {
    const father = presetParents.find((p) => p.gender === 'male')!;
    const mother = presetParents.find((p) => p.gender === 'female')!;
    const ask = (state: LitterAdoptionState, litterSeed: string, now: number, abandon = false) =>
      requestDailyLitter(config, state, { father, mother, litterSeed, nowTimestamp: now, timezoneOffsetMinutes: TZ, abandonCurrentLitter: abandon });

    let state: LitterAdoptionState = { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null };
    for (let n = 1; n <= DAILY_FREE_LITTER_LIMIT; n += 1) {
      const r = ask(state, `tc10-n01-${n}`, T0 + n * 1000, true);
      if (!r.ok) throw new Error('precondition');
      state = r.state;
    }
    const seed = `tc10-n01-${DAILY_FREE_LITTER_LIMIT}`;
    const snapshot = JSON.stringify(state);
    // 同 seed + 同日回撥（早於 lastLitterGeneratedAt）➔ 拒絕、state 不變
    const sameDayRollback = ask(state, seed, T0 + 500);
    expect(sameDayRollback).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!sameDayRollback.ok) expect(sameDayRollback.state).toBe(state);
    // 同 seed + 本地日期倒退（序列化還原後）➔ 拒絕
    const restoredRollback = ask(JSON.parse(snapshot) as LitterAdoptionState, seed, T0 - 24 * HOUR);
    expect(restoredRollback).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!restoredRollback.ok) expect(JSON.stringify(restoredRollback.state)).toBe(snapshot);
    // 同 seed + 同日已達 3 胎 ➔ 仍還原既有當胎
    const sameDay = ask(state, seed, T0 + 9000);
    expect(sameDay.ok && sameDay.reused).toBe(true);
    if (sameDay.ok) expect(sameDay.state).toBe(state);
    // 同 seed + 跨本地午夜 ➔ reused、胎數不扣減（重置為 0）、dailyLimits 同步至新日
    const crossDay = ask(state, seed, T0 + 24 * HOUR);
    expect(crossDay.ok && crossDay.reused).toBe(true);
    if (!crossDay.ok) return;
    expect(crossDay.litter).toBe(state.activePendingLitter);
    expect(crossDay.state.dailyLimits).toMatchObject({
      localDate: '2026-11-30',
      lastActiveLocalDate: '2026-11-30',
      littersGeneratedToday: 0,
      lastLitterGeneratedAt: T0 + DAILY_FREE_LITTER_LIMIT * 1000,
    });
    expect(JSON.stringify(state)).toBe(snapshot);
    // 跨日重播後再回撥至前一日 ➔ 拒絕
    const backAgain = ask(crossDay.state, seed, T0 + 9000);
    expect(backAgain).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    expect(getDailyLitterStatus(crossDay.state, T0 + 24 * HOUR, TZ)).toMatchObject({
      localDate: '2026-11-30',
      littersGeneratedToday: 0,
      remainingLitters: DAILY_FREE_LITTER_LIMIT,
      hasPendingLitter: true,
      canAbandonPendingLitter: true,
    });
  });

  it('accountMeta 舊存檔遷移回填 ownedPetIds，AdoptionSlotPolicy = maxFreeOwnedPets + purchasedExtraPetSlots', () => {
    const migrated = ensureAccountMeta({ pet: { id: 'legacy-pet-uuid' } });
    expect(migrated).toEqual({ accountId: 'local-default-account', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: ['legacy-pet-uuid'] });
    expect(calculateAdoptionSlotPolicy(migrated)).toEqual({
      maxFreeOwnedPets: 1,
      purchasedExtraPetSlots: 0,
      totalAllowedPets: 1,
      ownedPetCount: 1,
      remainingSlots: 0,
    });
    expect(ensureAccountMeta({})).toMatchObject({ ownedPetIds: [] });
    expect(
      calculateAdoptionSlotPolicy({ accountId: 'a', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 2, ownedPetIds: ['x'] }).remainingSlots,
    ).toBe(2);
  });
});
