/**
 * UI Token 存取層（U-9）：`content/ui/ui-tokens.v1.json` 為唯一數值正本。
 *
 * 元件只能透過 {@link tokenVar}／{@link pairClass} 以 token 名稱引用顏色與尺寸，不得寫死色碼／尺寸。
 * 本檔是全 App 唯一把 token 數值轉成 CSS（含 `px` 單位）的地方（`test/no-hardcoded-style.test.ts` 會掃描其他原始碼）。
 * 純 TypeScript，不依賴 React／DOM。
 */
import rawTokens from '../../../../content/ui/ui-tokens.v1.json';

export interface ContrastPairSpec {
  readonly id: string;
  readonly text: string;
  readonly background: string;
  readonly usage?: string;
  readonly reason?: string;
}

export interface UiTokens {
  readonly colors: Readonly<Record<string, string>>;
  readonly probabilityBar: Readonly<Record<'likeFather' | 'likeMother' | 'surprise', string>>;
  readonly font: { readonly 'font.family': string; readonly styles: Readonly<Record<string, { readonly size: number; readonly weight: number }>> };
  readonly dimensions: Readonly<Record<string, number>>;
  /** 非 px／非 #RRGGBB 之字面值 token（如 em 長度、含透明度之 rgb()）。 */
  readonly literals: Readonly<Record<string, string>>;
  readonly stroke: Readonly<Record<string, { readonly width: string; readonly color: string }>>;
  readonly shadow: Readonly<Record<string, { readonly x: number; readonly y: number; readonly blur: number; readonly color: string }>>;
  readonly contrast: { readonly minimumRatio: number; readonly pairs: readonly ContrastPairSpec[]; readonly exemptions: readonly ContrastPairSpec[] };
}

export const UI_TOKENS: UiTokens = rawTokens as unknown as UiTokens;

/** token 名稱 → CSS 自訂屬性名稱（`color.bg.paper` → `--color-bg-paper`）。 */
export function cssVarName(token: string): string {
  return `--${token.replace(/\./g, '-')}`;
}

/** 全部可引用之 token 名稱（顏色、尺寸、字級、描邊、陰影、字型家族）。 */
export function knownTokenNames(tokens: UiTokens = UI_TOKENS): ReadonlySet<string> {
  const names = new Set<string>();
  for (const k of Object.keys(tokens.colors)) names.add(k);
  for (const k of Object.keys(tokens.dimensions)) names.add(k);
  for (const k of Object.keys(tokens.literals)) names.add(k);
  for (const k of Object.keys(tokens.font.styles)) names.add(k);
  for (const k of Object.keys(tokens.stroke)) names.add(k);
  for (const k of Object.keys(tokens.shadow)) names.add(k);
  names.add('font.family');
  return names;
}

/** 以 token 名稱取得 `var(--…)`；未知 token 立即拋錯（避免拼錯而靜默失效）。 */
export function tokenVar(token: string, tokens: UiTokens = UI_TOKENS): string {
  if (!knownTokenNames(tokens).has(token)) throw new Error(`未知 UI token：${token}`);
  return `var(${cssVarName(token)})`;
}

/** 字級 token 之 CSS 變數（`font.title` → size／weight 兩個變數）。 */
export function fontSizeVar(token: string): string {
  if (UI_TOKENS.font.styles[token] === undefined) throw new Error(`未知字級 token：${token}`);
  return `var(${cssVarName(token)}-size)`;
}

/** 全部已宣告之文字＋底色配對 id（含 disabled 豁免）。 */
export function knownPairIds(tokens: UiTokens = UI_TOKENS): ReadonlySet<string> {
  return new Set([...tokens.contrast.pairs, ...tokens.contrast.exemptions].map((p) => p.id));
}

/** 配對 id → CSS class（`button.primary` → `pair-button-primary`）；未知配對拋錯。 */
export function pairClass(id: string, tokens: UiTokens = UI_TOKENS): string {
  if (!knownPairIds(tokens).has(id)) throw new Error(`未宣告之文字＋底色配對：${id}（須先列入 ui-tokens.v1.json contrast）`);
  return `pair-${id.replace(/\./g, '-')}`;
}

function px(n: number): string {
  return `${n}px`;
}

/** 產生 `:root` 之 CSS 自訂屬性（名稱 → 值）。 */
export function buildCssVariables(tokens: UiTokens = UI_TOKENS): Record<string, string> {
  const vars: Record<string, string> = {};
  // 不同 token 對應到同一個 CSS 變數名稱時立即拋錯（避免互相覆蓋）
  const set = (name: string, value: string): void => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`CSS 變數名稱衝突：${name}`);
    vars[name] = value;
  };
  for (const [k, v] of Object.entries(tokens.colors)) set(cssVarName(k), v);
  for (const [k, v] of Object.entries(tokens.dimensions)) set(cssVarName(k), px(v));
  for (const [k, v] of Object.entries(tokens.literals)) set(cssVarName(k), v);
  for (const [k, v] of Object.entries(tokens.font.styles)) {
    set(`${cssVarName(k)}-size`, px(v.size));
    set(`${cssVarName(k)}-weight`, String(v.weight));
  }
  set(cssVarName('font.family'), tokens.font['font.family']);
  for (const [k, v] of Object.entries(tokens.stroke)) {
    const width = tokens.dimensions[v.width];
    const color = tokens.colors[v.color];
    if (width === undefined || color === undefined) throw new Error(`描邊 token ${k} 引用不存在之 token`);
    set(cssVarName(k), `${px(width)} solid ${color}`);
  }
  for (const [k, v] of Object.entries(tokens.shadow)) set(cssVarName(k), `${px(v.x)} ${px(v.y)} ${px(v.blur)} ${v.color}`);
  for (const [k, v] of Object.entries(tokens.probabilityBar)) {
    if (tokens.colors[v] === undefined) throw new Error(`機率條 ${k} 引用不存在之色彩 token ${v}`);
    set(`--prob-${k}`, `var(${cssVarName(v)})`);
  }
  return vars;
}

/** 產生 `:root{…}` 與每組配對之 `.pair-*{color;background-color}` 規則文字。 */
export function buildTokenStylesheet(tokens: UiTokens = UI_TOKENS): string {
  const vars = buildCssVariables(tokens);
  const root = `:root{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v};`)
    .join('')}}`;
  const pairs = [...tokens.contrast.pairs, ...tokens.contrast.exemptions]
    .map((p) => `.${pairClass(p.id, tokens)}{color:var(${cssVarName(p.text)});background-color:var(${cssVarName(p.background)});}`)
    .join('\n');
  return `${root}\n${pairs}\n`;
}

/** `document.fonts.check()` 用之字型描述（以 `font.body` 字級＋ U-8 第一順位字型家族）。 */
export function primaryFontCheckDescriptor(tokens: UiTokens = UI_TOKENS): string {
  const body = tokens.font.styles['font.body'];
  if (body === undefined) throw new Error('缺少 font.body 字級 token');
  const first = tokens.font['font.family'].split(',')[0]!.trim();
  return `${px(body.size)} ${first}`;
}
