/**
 * SHINUAN-VS-WEB-01（Issue #124）U-11：UI Token 自動對比度測試。
 *
 * 純 TypeScript、零新依賴：自行實作 WCAG 2.x 相對亮度與對比度公式（不引用 App 程式碼，避免以待測程式驗證自己）。
 * 驗證 `content/ui/ui-tokens.v1.json` 中 `contrast.pairs` 列出之全部「文字色＋底色」配對皆達 `contrast.minimumRatio`（4.5:1）；
 * 豁免只允許 `contrast.exemptions`（僅限 disabled），失敗時訊息列出配對 id、token 名稱、色碼與實測比值。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const TOKENS_PATH = join(import.meta.dirname, '..', '..', 'content', 'ui', 'ui-tokens.v1.json');

interface ContrastPair {
  readonly id: string;
  readonly text: string;
  readonly background: string;
  readonly usage?: string;
  readonly reason?: string;
}

interface UiTokensFile {
  readonly colors: Readonly<Record<string, string>>;
  readonly probabilityBar: Readonly<Record<string, string>>;
  readonly font: { readonly 'font.family': string; readonly styles: Readonly<Record<string, { size: number; weight: number }>> };
  readonly contrast: {
    readonly minimumRatio: number;
    readonly pairs: readonly ContrastPair[];
    readonly exemptions: readonly ContrastPair[];
  };
}

const HEX = /^#[0-9A-Fa-f]{6}$/;

function channel(v8: number): number {
  const c = v8 / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x 相對亮度。 */
function relativeLuminance(hex: string): number {
  if (!HEX.test(hex)) throw new Error(`不是 #RRGGBB 色碼：${hex}`);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x 對比度 (L1 + 0.05) / (L2 + 0.05)。 */
function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

interface PairResult {
  readonly id: string;
  readonly textToken: string;
  readonly bgToken: string;
  readonly textHex: string;
  readonly bgHex: string;
  readonly ratio: number;
  readonly pass: boolean;
}

/** 解析 token 名或直接色碼。 */
function resolveColor(colors: Readonly<Record<string, string>>, tokenOrHex: string): string {
  if (HEX.test(tokenOrHex)) return tokenOrHex;
  const v = colors[tokenOrHex];
  if (v === undefined) throw new Error(`未知色彩 token：${tokenOrHex}`);
  return v;
}

function evaluatePairs(colors: Readonly<Record<string, string>>, pairs: readonly ContrastPair[], minimum: number): PairResult[] {
  return pairs.map((p) => {
    const textHex = resolveColor(colors, p.text);
    const bgHex = resolveColor(colors, p.background);
    const ratio = contrastRatio(textHex, bgHex);
    return { id: p.id, textToken: p.text, bgToken: p.background, textHex, bgHex, ratio, pass: ratio >= minimum };
  });
}

function formatFailures(results: readonly PairResult[], minimum: number): string {
  return results
    .filter((r) => !r.pass)
    .map((r) => `${r.id}：文字 ${r.textToken}（${r.textHex}）＋底色 ${r.bgToken}（${r.bgHex}）實測 ${r.ratio.toFixed(2)}:1 < ${minimum}:1`)
    .join('\n');
}

const tokens = JSON.parse(readFileSync(TOKENS_PATH, 'utf8')) as UiTokensFile;
const MIN = tokens.contrast.minimumRatio;

describe('U-11 ui-tokens.v1.json 對比度（WCAG >= 4.5:1）', () => {
  it('最低對比度門檻為 4.5', () => {
    expect(MIN).toBe(4.5);
  });

  it('全部色彩 token 皆為 #RRGGBB', () => {
    const bad = Object.entries(tokens.colors).filter(([, v]) => !HEX.test(v));
    expect(bad, `非 #RRGGBB：${JSON.stringify(bad)}`).toEqual([]);
  });

  it('配對 id 不重複，且引用之 token 皆存在於 colors', () => {
    const all = [...tokens.contrast.pairs, ...tokens.contrast.exemptions];
    const ids = all.map((p) => p.id);
    expect(new Set(ids).size, `重複 id：${ids.join(',')}`).toBe(ids.length);
    const missing = all.flatMap((p) => [p.text, p.background]).filter((t) => tokens.colors[t] === undefined);
    expect(missing, `未知 token：${missing.join(',')}`).toEqual([]);
  });

  it('全部「文字色＋底色」配對皆 >= 4.5:1（失敗列出 token 名與實測比值）', () => {
    const results = evaluatePairs(tokens.colors, tokens.contrast.pairs, MIN);
    expect(results.length).toBeGreaterThan(0);
    const failures = formatFailures(results, MIN);
    expect(failures, `對比度不足：\n${failures}`).toBe('');
  });

  it('全部文字色 token（color.text.*）至少出現在一組受檢配對中', () => {
    const textTokens = Object.keys(tokens.colors).filter((k) => k.startsWith('color.text.'));
    const used = new Set(tokens.contrast.pairs.map((p) => p.text));
    expect(textTokens.filter((t) => !used.has(t))).toEqual([]);
  });

  it('主按鈕文字一律 color.text.primary（U-9）', () => {
    const primary = tokens.contrast.pairs.filter((p) => p.id.startsWith('button.primary'));
    expect(primary.length).toBeGreaterThan(0);
    for (const p of primary) expect(p.text).toBe('color.text.primary');
  });

  it('豁免表僅限 disabled，且豁免配對確實低於門檻（否則不需豁免）', () => {
    expect(tokens.contrast.exemptions.length).toBeGreaterThan(0);
    for (const e of tokens.contrast.exemptions) {
      expect(e.id.includes('disabled'), `豁免僅限 disabled：${e.id}`).toBe(true);
      expect(e.text.startsWith('color.disabled.') && e.background.startsWith('color.disabled.'), `${e.id} 須使用 color.disabled.* token`).toBe(true);
      expect(typeof e.reason === 'string' && e.reason.length > 0, `${e.id} 須載明豁免理由`).toBe(true);
    }
    const exempt = evaluatePairs(tokens.colors, tokens.contrast.exemptions, MIN);
    for (const r of exempt) expect(r.pass, `${r.id} 實測 ${r.ratio.toFixed(2)}:1`).toBe(false);
  });

  it('負向：#FFFFFF 白字＋珊瑚底 color.accent.coral 約 2.08:1，必定失敗並列出 token 名與比值', () => {
    const results = evaluatePairs(tokens.colors, [{ id: 'probe.whiteOnCoral', text: '#FFFFFF', background: 'color.accent.coral' }], MIN);
    const r = results[0]!;
    expect(r.ratio).toBeCloseTo(2.08, 2);
    expect(r.pass).toBe(false);
    const msg = formatFailures(results, MIN);
    expect(msg).toContain('probe.whiteOnCoral');
    expect(msg).toContain('color.accent.coral');
    expect(msg).toContain('2.08:1');
  });

  it('正向：#3A281E 深褐字＋珊瑚底 color.accent.coral 約 6.73:1，必定通過', () => {
    const r = evaluatePairs(tokens.colors, [{ id: 'probe.brownOnCoral', text: '#3A281E', background: 'color.accent.coral' }], MIN)[0]!;
    expect(r.ratio).toBeCloseTo(6.73, 2);
    expect(r.pass).toBe(true);
    expect(tokens.colors['color.text.primary']).toBe('#3A281E');
  });

  it('U-8 字型堆疊與 PO 核准原文一致', () => {
    expect(tokens.font['font.family']).toBe('"jf-openhuninn", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif');
  });

  it('不含貓毛色欄位（毛色屬遺傳規則，不得放入 UI token）', () => {
    const text = JSON.stringify(tokens);
    for (const k of ['primaryHex', 'secondaryHex', 'coatPattern', 'furColor']) expect(text.includes(k), k).toBe(false);
  });
});
