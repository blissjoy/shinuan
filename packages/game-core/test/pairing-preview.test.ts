/**
 * S1-04 `calculatePairingPreviewProbability` 精確枚舉測試（S1-04 設計 §3 第 4 點；派工包 §2.1 澄清 #3）。
 */
import { describe, expect, it } from 'vitest';
import {
  GeneticsError,
  PAIRING_PREVIEW_TOTAL_WEIGHT,
  calculateOffspringColorFamilyWeights,
  calculatePairingPreviewProbability,
  largestRemainderPercents,
} from '../src/index';
import { parent } from './individual-helpers';

describe('固定驗算範例（S1-04 §3 第 4 點第 5 項）', () => {
  it('範例 A：純黑攜稀釋公 × 純藍母 → 50 / 50 / 0', () => {
    const father = parent('male', { dilute: ['D', 'd'] });
    const mother = parent('female', { dilute: ['d', 'd'] });
    expect(calculatePairingPreviewProbability(father, mother)).toEqual({
      sameFamily: false,
      likeFatherPct: 50,
      likeMotherPct: 50,
      surprisePct: 0,
    });
  });

  it('範例 B：海豹重點公 × 奶油虎斑母（具 XXY 條件）→ 0 / 0 / 100，且精確分布吻合設計', () => {
    const father = parent('male', { colorpoint: ['cs', 'cs'] });
    const mother = parent('female', { orange: ['O', 'O'], dilute: ['d', 'd'], colorpoint: ['C', 'cs'] });
    expect(calculatePairingPreviewProbability(father, mother)).toEqual({
      sameFamily: false,
      likeFatherPct: 0,
      likeMotherPct: 0,
      surprisePct: 100,
    });
    const weights = calculateOffspringColorFamilyWeights(father.coatGenotype, mother.coatGenotype);
    const pct = (family: string) => ((weights.get(family as never) ?? 0) / PAIRING_PREVIEW_TOTAL_WEIGHT) * 100;
    // 母寶 25% 濃玳瑁 + 公寶 XXY 0.5% 濃玳瑁；玳瑁重點同理；正常公寶 24.5% 濃橘、24.5% 火焰重點
    expect(pct('tortoiseshell')).toBeCloseTo(25.5, 10);
    expect(pct('colorpoint_tortie')).toBeCloseTo(25.5, 10);
    expect(pct('ginger')).toBeCloseTo(24.5, 10);
    expect(pct('colorpoint_flame')).toBeCloseTo(24.5, 10);
  });
});

describe('同色系合併與加總恆為 100', () => {
  it('雙親同色系 → { sameFamily: true, likeBothPct, surprisePct }', () => {
    const result = calculatePairingPreviewProbability(parent('male'), parent('female'));
    expect(result).toEqual({ sameFamily: true, likeBothPct: 100, surprisePct: 0 });
    // 純黑攜稀釋 × 純黑攜稀釋：25% 稀釋藍為驚喜
    const carrier = calculatePairingPreviewProbability(parent('male', { dilute: ['D', 'd'] }), parent('female', { dilute: ['d', 'D'] }));
    expect(carrier).toEqual({ sameFamily: true, likeBothPct: 75, surprisePct: 25 });
  });

  it('多組配對之整數百分比總和皆為 100，權重總和等於精確分母', () => {
    const fathers = [
      parent('male', { orange: ['O'], whiteSpotting: ['S', 's'], coatLength: ['l', 'l'] }),
      parent('male', { colorpoint: ['C', 'cs'], dilute: ['D', 'd'], agouti: ['A', 'a'] }),
      parent('male', { dominantWhite: ['W', 'w'], silverInhibitor: ['I', 'i'] }),
    ];
    const mothers = [
      parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'], black: ['B', 'b'] }),
      parent('female', { colorpoint: ['cs', 'cs'], dilute: ['d', 'd'] }),
      parent('female', { silverInhibitor: ['I', 'i'], agouti: ['A', 'A'] }),
    ];
    for (const f of fathers) {
      for (const m of mothers) {
        const result = calculatePairingPreviewProbability(f, m);
        const values = Object.entries(result).filter(([k]) => k !== 'sameFamily').map(([, v]) => v as number);
        expect(values.reduce((a, b) => a + b, 0)).toBe(100);
        for (const v of values) expect(Number.isInteger(v) && v >= 0 && v <= 100).toBe(true);
        let sum = 0;
        for (const w of calculateOffspringColorFamilyWeights(f.coatGenotype, m.coatGenotype).values()) sum += w;
        expect(sum).toBe(PAIRING_PREVIEW_TOTAL_WEIGHT);
      }
    }
  });

  it('E1 條件：非橘父 × 純橘母之玳瑁權重 = 母寶 50% + XXY 1%；無雙色條件時 0% XXY', () => {
    const weights = calculateOffspringColorFamilyWeights(parent('male').coatGenotype, parent('female', { orange: ['O', 'O'] }).coatGenotype);
    expect(weights.get('tortoiseshell')).toBe(PAIRING_PREVIEW_TOTAL_WEIGHT * 0.51);
    expect(weights.get('ginger')).toBe(PAIRING_PREVIEW_TOTAL_WEIGHT * 0.49);
    const none = calculateOffspringColorFamilyWeights(parent('male', { orange: ['O'] }).coatGenotype, parent('female', { orange: ['O', 'O'] }).coatGenotype);
    expect([...none.keys()]).toEqual(['ginger']);
  });

  it('相同輸入恆得完全一致結果', () => {
    const f = parent('male', { orange: ['O'], dilute: ['D', 'd'], whiteSpotting: ['S', 's'] });
    const m = parent('female', { orange: ['O', 'o'], colorpoint: ['C', 'cs'] });
    expect(calculatePairingPreviewProbability(f, m)).toEqual(calculatePairingPreviewProbability(f, m));
  });
});

describe('最大餘數法與固定平手優先序', () => {
  it('三方平手依 father > mother > surprise 補足差額', () => {
    expect(largestRemainderPercents([1, 1, 1], 3)).toEqual([34, 33, 33]);
    expect(largestRemainderPercents([1, 1], 2)).toEqual([50, 50]);
    expect(largestRemainderPercents([1, 2], 3)).toEqual([33, 67]);
    expect(largestRemainderPercents([2, 2, 2, 1], 7)).toEqual([29, 29, 28, 14]);
  });
});

describe('fail-closed', () => {
  it('性別錯置或非法基因型 → INVALID_PRESET_PARENT', () => {
    expect(() => calculatePairingPreviewProbability(parent('female'), parent('female'))).toThrow(GeneticsError);
    expect(() => calculatePairingPreviewProbability(parent('male'), parent('female', { orange: ['O'] }))).toThrow(/orange/);
    expect(() => calculatePairingPreviewProbability(parent('male', { orange: ['O', 'o'] }), parent('female'))).toThrow(/orange/);
  });
});
