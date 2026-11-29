/**
 * S1-04 個體父母模式遺傳引擎單元測試（S1-04 設計 §2.2、§2.4、§3；PO Q1 = A、Q4 第 5 項）。
 *
 * 以受控 sequenceRng 精確驗證亂數消耗順序與門檻邊界；以固定種子驗證確定性與覆寫契約。
 */
import { describe, expect, it } from 'vitest';
import { APPEARANCE_LAYER_NAMES } from '@shinuan/contracts';
import {
  GENETICS_VERSION,
  GeneticsError,
  INDIVIDUAL_COMMON_TRAIT_WHITELISTS,
  PRNG_ALGORITHM_VERSION,
  createSeededRandom,
  deriveKittenSeed,
  drawLitterSize,
  generateKittenFromParents,
  generateLitterFromParents,
  inheritCoatGenotype,
  inheritIrisPigment,
  resolveNoseAndPawPadColors,
  resolvePupilColor,
} from '../src/index';
import { V1_CONFIG, sequenceRng } from './helpers';
import { genotype, parent } from './individual-helpers';

describe('inheritCoatGenotype 亂數消耗順序（gender ➔ momO ➔［rXxy］➔ 8 常染色體 × 2）', () => {
  const hetero = {
    black: ['B', 'b'],
    dilute: ['D', 'd'],
    agouti: ['A', 'a'],
    colorpoint: ['C', 'cs'],
    whiteSpotting: ['S', 's'],
    dominantWhite: ['W', 'w'],
    silverInhibitor: ['I', 'i'],
    coatLength: ['L', 'l'],
  };
  const dad = parent('male', { ...hetero, orange: ['o'] });
  const mom = parent('female', { ...hetero, orange: ['O', 'o'] });

  it('母寶：18 次（無 rXxy）；先爸後媽，r < 0.5 取 pair[0]', () => {
    // gender 0.5 -> female；momO 0.49 -> 'O'；之後 16 次交替 0.1（取 [0]）/ 0.9（取 [1]）
    const values = [0.5, 0.49, ...Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 0.1 : 0.9))];
    const rng = sequenceRng(values);
    const r = inheritCoatGenotype(dad, mom, rng);
    expect(rng.consumed).toBe(18);
    expect(r.gender).toBe('female');
    expect(r.genotype.orange).toEqual(['o', 'O']);
    expect(r.genotype.black).toEqual(['B', 'b']);
    expect(r.genotype.coatLength).toEqual(['L', 'l']);
    expect(r).toMatchObject({ xxyEligible: false, xxyTriggered: false });
  });

  it('公寶具雙色條件：19 次；rXxy < 0.02 觸發 XXY；0.02 邊界不觸發', () => {
    const trigger = sequenceRng([0.49, 0.6, 0.019999, ...new Array(16).fill(0.1)]);
    const xxy = inheritCoatGenotype(dad, mom, trigger);
    expect(trigger.consumed).toBe(19);
    expect(xxy).toMatchObject({ gender: 'male', xxyEligible: true, xxyTriggered: true });
    expect(xxy.genotype.orange).toEqual(['O', 'o']);

    const boundary = sequenceRng([0.49, 0.6, 0.02, ...new Array(16).fill(0.1)]);
    const normal = inheritCoatGenotype(dad, mom, boundary);
    expect(normal.xxyTriggered).toBe(false);
    expect(normal.genotype.orange).toEqual(['o']);
  });

  it('公寶無雙色條件（純 o × 純 o）：不抽 rXxy，18 次', () => {
    const rng = sequenceRng([0.1, 0.1, ...new Array(16).fill(0.1)]);
    const r = inheritCoatGenotype(parent('male'), parent('female'), rng);
    expect(rng.consumed).toBe(18);
    expect(r).toMatchObject({ gender: 'male', xxyEligible: false });
  });

  it('爸媽 X 色系互補（非橘父 × 純橘母）即具條件；forceGender 略過 rGender', () => {
    const rng = sequenceRng([0.3, 0.5, ...new Array(16).fill(0.1)]);
    const r = inheritCoatGenotype(parent('male'), parent('female', { orange: ['O', 'O'] }), rng, { forceGender: 'male' });
    expect(rng.consumed).toBe(18);
    expect(r).toMatchObject({ gender: 'male', xxyEligible: true, xxyTriggered: false });
    expect(r.genotype.orange).toEqual(['O']);
  });
});

describe('真實眼色（S1-04 §2.4）', () => {
  it('inheritIrisPigment 偶數／奇數門檻邊界與鏡像對稱', () => {
    const at = (a: 0 | 1 | 2, b: 0 | 1 | 2, r: number) => inheritIrisPigment(a, b, sequenceRng([r]));
    expect([0.2499, 0.25, 0.7499, 0.75].map((r) => at(0, 2, r))).toEqual([0, 1, 1, 2]);
    expect([0.2499, 0.25, 0.75].map((r) => at(0, 0, r))).toEqual([0, 0, 1]);
    expect([0.2499, 0.25, 0.75].map((r) => at(2, 2, r))).toEqual([1, 2, 2]);
    expect([0.4999, 0.5].map((r) => at(0, 1, r))).toEqual([0, 1]);
    expect([0.4999, 0.5].map((r) => at(1, 2, r))).toEqual([1, 2]);
  });

  it('情況 A 顯性純白：rIris ＋ rEye（35% 藍／15% 異色／50% 底層）', () => {
    const g = genotype({ dominantWhite: ['W', 'w'] });
    const pick = (rEye: number) => {
      const rng = sequenceRng([0.5, rEye]);
      const r = resolvePupilColor(g, 0, 0, rng);
      expect(rng.consumed).toBe(2);
      return r.pupilColor;
    };
    expect([0.3499, 0.35, 0.4999, 0.5].map(pick)).toEqual(['sapphire', 'heterochromia_blue_gold', 'heterochromia_blue_gold', 'emerald']);
  });

  it('情況 B 重點色：僅 rIris，100% sapphire；底層 irisPigment 仍遺傳', () => {
    const rng = sequenceRng([0.9]);
    const r = resolvePupilColor(genotype({ colorpoint: ['cs', 'cs'] }), 2, 2, rng);
    expect(rng.consumed).toBe(1);
    expect(r).toEqual({ irisPigment: 2, pupilColor: 'sapphire', eyeCase: 'colorpoint' });
  });

  it('情況 C 帶白斑：5% 藍／5% 異色／90% 底層；情況 D 一般：僅 rIris', () => {
    const c = (rEye: number) => resolvePupilColor(genotype({ whiteSpotting: ['S', 's'] }), 1, 1, sequenceRng([0.5, rEye])).pupilColor;
    expect([0.0499, 0.05, 0.0999, 0.1].map(c)).toEqual(['sapphire', 'heterochromia_blue_gold', 'heterochromia_blue_gold', 'amber']);
    const rng = sequenceRng([0.99]);
    expect(resolvePupilColor(genotype(), 1, 2, rng)).toEqual({ irisPigment: 2, pupilColor: 'copper', eyeCase: 'base_iris' });
    expect(rng.consumed).toBe(1);
  });
});

describe('generateKittenFromParents', () => {
  const dad = parent('male', { orange: ['O'], dilute: ['D', 'd'], coatLength: ['L', 'l'], irisPigment: 0 }, 'maine_coon', 'dad-01');
  const mom = parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'], coatLength: ['l', 'l'], irisPigment: 2 }, 'ragdoll', 'mom-01');

  it('確定性、全面凍結，並鎖定父母 ID 與版本', () => {
    const a = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'kitten-seed-001' });
    const b = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'kitten-seed-001' });
    expect(a).toEqual(b);
    expect(Object.isFrozen(a.genetics)).toBe(true);
    expect(Object.isFrozen(a.genetics.coatGenotype)).toBe(true);
    expect(a.genetics).toMatchObject({
      seed: 'kitten-seed-001',
      prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
      geneticsVersion: GENETICS_VERSION,
      rulesVersion: 'v1',
      fatherBreed: 'maine_coon',
      motherBreed: 'ragdoll',
      fatherPetId: 'dad-01',
      motherPetId: 'mom-01',
    });
    expect(a.genetics.noseColor).toEqual(resolveNoseAndPawPadColors(a.genetics.coatGenotype!).noseColor);
  });

  it('步驟 3 覆寫：pupilColor 依遺傳、coatPattern 依表現型（星空例外）、尾巴依毛長（短尾／麒麟尾例外）', () => {
    let starry = 0;
    for (let i = 0; i < 400; i += 1) {
      const r = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: `override-${i}` });
      const raw = r.trace.rawLayers;
      const final = r.genetics.appearance;
      if (raw.coatPattern === 'starry_rare') {
        starry += 1;
        expect(final.coatPattern).toBe('starry_rare');
      } else {
        expect(final.coatPattern).toBe(r.trace.geneticLayers.coatPattern);
      }
      if (raw.tail === 'short_bobtail' || raw.tail === 'kinked_kirin') expect(final.tail).toBe(raw.tail);
      else expect(final.tail).toBe(r.genetics.coatLength === 'long' ? 'fluffy_plume' : 'long_straight');
      expect(r.trace.geneticLayers.pupilColor).toBe(final.pupilColor);
    }
    expect(starry).toBeGreaterThan(0);
  });

  it('includeQuirks: false 不抽小怪癖且不影響外觀', () => {
    const full = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'q-seed' });
    const noQuirks = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'q-seed', includeQuirks: false });
    expect(noQuirks.quirks).toEqual([]);
    expect(noQuirks.genetics).toEqual(full.genetics);
  });

  it('注入 rng 與以 seed 建立之 rng 結果一致', () => {
    const viaSeed = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'rng-seed' });
    const viaRng = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'rng-seed', rng: createSeededRandom('rng-seed') });
    expect(viaRng).toEqual(viaSeed);
  });

  it('個體模式變異白名單排除 short_legs／flat_face', () => {
    expect(INDIVIDUAL_COMMON_TRAIT_WHITELISTS.body).toEqual(['normal', 'chubby', 'large_fluffy', 'giant_fluffy']);
    expect(INDIVIDUAL_COMMON_TRAIT_WHITELISTS.head).toEqual(['standard_round', 'chubby_round', 'square_muzzle']);
    for (const layer of APPEARANCE_LAYER_NAMES) expect(INDIVIDUAL_COMMON_TRAIT_WHITELISTS[layer].length).toBeGreaterThan(0);
  });

  it('fail-closed：空 seed、非法 rng、父母性別錯置、未知品種', () => {
    expect(() => generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: '' })).toThrow(GeneticsError);
    expect(() =>
      generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'x', rng: {} as never }),
    ).toThrow(/rng/);
    expect(() => generateKittenFromParents(V1_CONFIG, { father: mom, mother: dad, seed: 'x' })).toThrow(/gender/);
    expect(() =>
      generateKittenFromParents(V1_CONFIG, { father: { ...dad, breedId: 'tiger' as never }, mother: mom, seed: 'x' }),
    ).toThrow(/breedId/);
    expect(() =>
      generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: 'x', rng: sequenceRng([1]) }),
    ).toThrow(/\[0, 1\)/);
  });
});

describe('generateLitterFromParents', () => {
  const dad = parent('male', { agouti: ['A', 'a'] });
  const mom = parent('female', { orange: ['O', 'o'] });

  it('drawLitterSize 門檻：< 0.30 → 3、< 0.70 → 4、其餘 → 5', () => {
    expect([0, 0.2999, 0.3, 0.6999, 0.7, 0.9999].map((r) => drawLitterSize(sequenceRng([r])))).toEqual([3, 3, 4, 4, 5, 5]);
  });

  it('每隻小貓使用派生種子 ${litterSeed}#kitten-${i}，預覽與單隻生成一致且遮罩 quirks', () => {
    const litter = generateLitterFromParents(V1_CONFIG, { father: dad, mother: mom, litterSeed: 'litter-abc' });
    expect(litter.kittens).toHaveLength(litter.litterSize);
    expect(litter).toMatchObject({ litterSeed: 'litter-abc', fatherParentId: dad.parentId, motherParentId: mom.parentId });
    litter.kittens.forEach((k, i) => {
      expect(k.kittenId).toBe(deriveKittenSeed('litter-abc', i));
      expect(k.kittenIndex).toBe(i);
      const full = generateKittenFromParents(V1_CONFIG, { father: dad, mother: mom, seed: k.kittenId });
      expect(k.genetics).toEqual(full.genetics);
      expect(k.hasHiddenQuirks).toBe(full.quirks.length > 0);
      expect(Object.keys(k).sort()).toEqual(['basePersonality', 'genetics', 'geneticsSummaryTags', 'hasHiddenQuirks', 'kittenId', 'kittenIndex']);
      expect('quirks' in k).toBe(false);
    });
    expect(Object.isFrozen(litter)).toBe(true);
  });

  it('空 litterSeed → INVALID_SEED', () => {
    expect(() => generateLitterFromParents(V1_CONFIG, { father: dad, mother: mom, litterSeed: '' })).toThrow(GeneticsError);
  });
});
