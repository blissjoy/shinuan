/**
 * SHINUAN-PARENTS-02（#200）D13 `preset-parents.v1.json` 色碼一致性測試
 * （S1-05 §2.2、§8.3；外觀對應規則依 S1-04 §2.3、§2.4、§2.5）。
 *
 * 不修改驗證器；全部斷言只針對通用規則，不寫死隻數與名單。
 * 色碼 ID 不入 JSON：以 parentId 後綴（`sys-<品種代碼>-<m|f>-<色碼代碼>` 的色碼代碼）搭配 breedId 分組。
 */
import { describe, expect, it } from 'vitest';
import { PRESET_PARENTS_FILE } from '../src/index';
import { readContentJson } from './fixtures';

type Alleles = readonly string[];
interface Parent {
  parentId: string;
  name: string;
  breedId: string;
  gender: 'male' | 'female';
  sourceType: string;
  portraitAssetId: string | null;
  appearanceLayers: Record<string, string>;
  coatGenotype: {
    orange: Alleles;
    black: Alleles;
    dilute: Alleles;
    agouti: Alleles;
    colorpoint: Alleles;
    whiteSpotting: Alleles;
    dominantWhite: Alleles;
    silverInhibitor: Alleles;
    coatLength: Alleles;
    irisPigment: number;
  };
}

const parents = (readContentJson(PRESET_PARENTS_FILE) as { parents: Parent[] }).parents;

const has = (a: Alleles, allele: string): boolean => a.includes(allele);
const homo = (a: Alleles, allele: string): boolean => a.length === 2 && a[0] === allele && a[1] === allele;
const genderCode = (p: Parent): 'm' | 'f' => (p.gender === 'male' ? 'm' : 'f');
const breedCode = (p: Parent): string => p.breedId.replaceAll('_', '-');
const colorwayCode = (p: Parent): string => p.parentId.slice(`sys-${breedCode(p)}-${genderCode(p)}-`.length);

/** S1-04 §2.3 `coatPattern` 推導；回傳 null＝規格未定義的組合（S1-04:126，#204 處理）。 */
const expectedCoatPattern = (g: Parent['coatGenotype']): string | null => {
  const white = has(g.whiteSpotting, 'S');
  if (has(g.dominantWhite, 'W')) return 'solid';
  if (homo(g.colorpoint, 'cs')) return white ? 'bicolor_tuxedo' : 'colorpoint';
  const hasO = has(g.orange, 'O');
  const hasLowerO = has(g.orange, 'o');
  if (hasO && hasLowerO) return white ? 'calico' : 'tortoiseshell';
  if (hasO) return white ? 'bicolor_tuxedo' : 'tabby_mackerel';
  const agouti = has(g.agouti, 'A');
  if (has(g.silverInhibitor, 'I')) {
    if (white) return null; // 銀色抑制 I/- ＋ 白斑 S/-：S1-04:126 未定義，另案 #204
    return agouti ? 'tabby_mackerel' : 'solid';
  }
  if (agouti) return white ? 'bicolor_tuxedo' : 'tabby_mackerel';
  return white ? 'bicolor_tuxedo' : 'solid';
};

const IRIS_COLORS = ['emerald', 'amber', 'copper'] as const;

describe('preset-parents.v1.json D13 一致性（S1-05 §8.3）', () => {
  it('parentId 唯一且符合命名規則 sys-<品種代碼>-<m|f>-<色碼代碼>', () => {
    expect(new Set(parents.map((p) => p.parentId)).size).toBe(parents.length);
    for (const p of parents) {
      const prefix = `sys-${breedCode(p)}-${genderCode(p)}-`;
      expect(p.parentId.startsWith(prefix), `${p.parentId} 前綴應為 ${prefix}`).toBe(true);
      expect(colorwayCode(p), p.parentId).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(p.sourceType, p.parentId).toBe('system');
    }
  });

  it('同色碼公母除 orange 外相同（9 個基因座、irisPigment、7 層外觀）', () => {
    const groups = new Map<string, Parent[]>();
    for (const p of parents) {
      const key = `${p.breedId}/${p.sourceType}/${colorwayCode(p)}`;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    expect(groups.size).toBeGreaterThan(0);
    for (const [key, members] of groups) {
      expect(members.length, key).toBeLessThanOrEqual(2);
      expect(new Set(members.map((m) => m.gender)).size, `${key} 同色碼同性別重複`).toBe(members.length);
      const male = members.find((m) => m.gender === 'male');
      const female = members.find((m) => m.gender === 'female');
      if (!male || !female) continue;
      const { orange: _om, ...maleRest } = male.coatGenotype;
      const { orange: _of, ...femaleRest } = female.coatGenotype;
      expect(maleRest, `${key} 基因座／irisPigment`).toStrictEqual(femaleRest);
      expect(male.appearanceLayers, `${key} 7 層外觀`).toStrictEqual(female.appearanceLayers);
      // 同色碼公母同為非雙色：公 [x]、母 [x, x]
      expect(female.coatGenotype.orange[0], key).toBe(female.coatGenotype.orange[1]);
      expect(male.coatGenotype.orange[0], key).toBe(female.coatGenotype.orange[0]);
    }
  });

  it('orange 依性別合法（公 1 個、母 2 個），雙色色碼（O/o）只有母', () => {
    const groups = new Map<string, Parent[]>();
    for (const p of parents) {
      const key = `${p.breedId}/${colorwayCode(p)}`;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    for (const p of parents) {
      expect(p.coatGenotype.orange, p.parentId).toHaveLength(p.gender === 'male' ? 1 : 2);
      if (p.gender === 'male') expect(p.coatGenotype.orange[0], p.parentId).toMatch(/^[Oo]$/);
    }
    for (const [key, members] of groups) {
      const bicolor = members.some((m) => has(m.coatGenotype.orange, 'O') && has(m.coatGenotype.orange, 'o'));
      if (bicolor) {
        expect(
          members.every((m) => m.gender === 'female'),
          `${key} 雙色色碼不得有公`,
        ).toBe(true);
      }
    }
  });

  it('外觀與基因型一致：coatPattern（S1-04 §2.3）', () => {
    for (const p of parents) {
      const expected = expectedCoatPattern(p.coatGenotype);
      // 規格未定義的組合（銀色抑制 I/- ＋ 白斑 S/-）明確跳過，另案 #204 處理；資料出現時另由下方測試擋下。
      if (expected === null) continue;
      expect(p.appearanceLayers.coatPattern, p.parentId).toBe(expected);
    }
  });

  it('資料不含規格未定義組合（銀色抑制 I/- ＋ 白斑 S/-，S1-04:126，#204 處理）', () => {
    const undefinedCombos = parents.filter((p) => expectedCoatPattern(p.coatGenotype) === null).map((p) => p.parentId);
    expect(undefinedCombos).toEqual([]);
  });

  it('外觀與基因型一致：pupilColor（S1-05 §2.2 第 3 點、S1-04 §2.4，D5）', () => {
    for (const p of parents) {
      const g = p.coatGenotype;
      const iris = IRIS_COLORS[g.irisPigment];
      const pupil = p.appearanceLayers.pupilColor;
      expect(iris, `${p.parentId} irisPigment 應為 0／1／2`).toBeDefined();
      if (has(g.dominantWhite, 'W')) {
        // 情況 A：虹膜色或 sapphire，不可為 heterochromia
        expect([iris, 'sapphire'], p.parentId).toContain(pupil);
      } else if (homo(g.colorpoint, 'cs')) {
        // 情況 B：cs/cs 必為 sapphire
        expect(pupil, p.parentId).toBe('sapphire');
      } else if (has(g.whiteSpotting, 'S')) {
        // 情況 C：虹膜色或 sapphire，不可為 heterochromia
        expect([iris, 'sapphire'], p.parentId).toContain(pupil);
      } else {
        // 情況 D：一般無白＝虹膜色
        expect(pupil, p.parentId).toBe(iris);
      }
      expect(pupil, p.parentId).not.toBe('heterochromia_blue_gold');
    }
  });

  it('外觀與基因型一致：tail（S1-05 §2.2 第 4 點）', () => {
    const shortTailBreeds = new Set(['british_shorthair', 'exotic']);
    for (const p of parents) {
      if (shortTailBreeds.has(p.breedId)) {
        expect(p.appearanceLayers.tail, p.parentId).toBe('short_bobtail');
      } else {
        const long = homo(p.coatGenotype.coatLength, 'l');
        expect(p.appearanceLayers.tail, p.parentId).toBe(long ? 'fluffy_plume' : 'long_straight');
      }
    }
  });
});
