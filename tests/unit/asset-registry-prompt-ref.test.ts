// SHINUAN-ART-REGISTRY-398 R3｜prompt 引用測試：清冊引用提示詞目錄時，指到的小節必須「產出」該素材並附 prompt 原文；
// 只把該檔列為參考圖或上傳底圖的小節不算數。
// 開發自測，不等於獨立 QA 驗收。
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..', '..');
const REG = join(ROOT, 'assets', 'registry');
const CATALOG = 'docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md';
const LINES = readFileSync(join(ROOT, CATALOG), 'utf8').split(/\r?\n/);

type Asset = { assetId: string; source: { prompt?: any } };
const assets: Asset[] = readdirSync(REG)
  .filter((f) => f.endsWith('.registry.json'))
  .flatMap((f) => JSON.parse(readFileSync(join(REG, f), 'utf8')).assets ?? []);

/** 目錄用另一個檔名稱呼的素材（同一張圖後來改名，或由多格圖切出）。 */
const OUTPUT_ALIAS: Record<string, string> = {
  '4A': '04a_cat_home_pencil_v1', // PO 選定畫風後改名為 4A.png
  room_bg__warm_day_empty: 'room_bg__warm_day', // R-01 的去背版
  room_bg__cozy_night_empty: 'room_bg__cozy_night', // R-02 的去背版
};

/** 素材在目錄裡的產出名稱：左右肢由成對圖切出，領養圖示由 6 合 1 圖切出。 */
function outputName(assetId: string): string {
  const name = assetId.slice(assetId.indexOf(':') + 1);
  if (OUTPUT_ALIAS[name]) return OUTPUT_ALIAS[name];
  // 第二章（#260 重繪）三個姿勢的檔名把部位寫在姿勢後面。
  const pose = /^body_torso__pose_(sleep_curl|jump_leap|belly_roll)__(.+)$/.exec(name);
  if (pose) return `pose_${pose[1]}_body__${pose[2]}`;
  const icon = /^ico_(\d\d[ab]?)_/.exec(name);
  if (icon) return `(ICO-${icon[1]})`;
  return name.replace(/^(arm|leg|ear)_[LR]__/, '$1_pair__');
}

const plain = (line: string) => line.replace(/[`*]/g, '');
const headingLevel = (line: string) => /^(#{1,6}) /.exec(line)?.[1]?.length ?? 0;
const isTask = (line: string) => /^- \[[ x]\] /.test(line);

/** 每一行是否在 ``` 區塊內（含圍欄行）；prompt 內的 # 與清單不可當成標題。 */
const FENCED: boolean[] = [];
{
  let inside = false;
  for (const line of LINES) {
    const fence = /^\s*```/.test(line);
    FENCED.push(inside || fence);
    if (fence) inside = !inside;
  }
}

/** anchor 格式：`sec-N`（取錨點下第一個標題的範圍）或 `sec-N｜標題文字`（該章內唯一符合的標題或項次）。 */
function resolveBlock(anchor: string): { title: string; body: string[]; prompt: string } {
  const split = anchor.indexOf('｜');
  const id = split < 0 ? anchor : anchor.slice(0, split);
  const start = LINES.indexOf(`<a id="${id}"></a>`);
  if (start < 0) throw new Error(`目錄沒有錨點 ${id}`);
  const first = LINES.findIndex((l, i) => i > start && headingLevel(l) > 0);
  const endOf = (from: number, stop: (line: string) => boolean) => {
    const end = LINES.findIndex((l, i) => i > from && !FENCED[i] && (stop(l) || l.startsWith('<a id=')));
    return end < 0 ? LINES.length : end;
  };
  let at = first;
  if (split >= 0) {
    // 章的範圍到下一個同級標題為止；章內的子錨點（如 sec-127-53）不切斷。
    const level = headingLevel(LINES[first]!);
    const next = LINES.findIndex((l, i) => i > first && !FENCED[i] && headingLevel(l) > 0 && headingLevel(l) <= level);
    const wanted = anchor.slice(split + 1);
    const hits: number[] = [];
    for (let i = first; i < (next < 0 ? LINES.length : next); i += 1) {
      const line = LINES[i]!;
      if (!FENCED[i] && (headingLevel(line) > 0 || isTask(line)) && plain(line).includes(wanted)) hits.push(i);
    }
    if (hits.length !== 1) throw new Error(`${anchor} 應對到唯一小節，實際 ${hits.length} 個`);
    at = hits[0]!;
  }
  const level = headingLevel(LINES[at]!);
  const end = endOf(at, (l) => (headingLevel(l) > 0 && (level === 0 || headingLevel(l) <= level)) || (level === 0 && isTask(l)));
  const body: string[] = [];
  const prompt: string[] = [];
  for (let i = at + 1; i < end; i += 1) (FENCED[i] ? prompt : body).push(LINES[i]!);
  return { title: plain(LINES[at]!), body: body.map(plain), prompt: prompt.filter((l) => !/^\s*```/.test(l)).join('\n') };
}

/** 回傳錯誤說明；null 代表小節確實產出這個素材且附 prompt。 */
function promptRefProblem(assetId: string, anchor: string): string | null {
  const block = resolveBlock(anchor);
  if (headingLevel(LINES[LINES.indexOf(`<a id="${anchor}"></a>`) + 2] ?? '') === 2) return '引用整章，沒有指到小節';
  if (block.prompt.trim().length < 100) return '小節沒有 prompt 原文';
  const want = outputName(assetId);
  // 只有標題（去掉「上傳…」以後）與存檔類欄位算產出；上傳、參考圖欄位與 prompt 內提到的檔名都不算。
  const outputs = [
    block.title.split('上傳')[0]!,
    ...block.body.filter((l) => /^(- )?(存檔|定稿存檔|原圖存檔|入庫目標|Repo 路徑|檔名)：/.test(l)),
  ];
  // 多格圖的各格名稱寫在 prompt 的編號清單行首。
  if (want.startsWith('(ICO-')) outputs.push(...block.prompt.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.split(':')[0]!));
  const escaped = want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exact = new RegExp(`(^|[^A-Za-z0-9_])${escaped}($|[^A-Za-z0-9_])`);
  return outputs.some((l) => exact.test(l)) ? null : `小節沒有把 ${want} 列為產出`;
}

describe('清冊 prompt 引用（#398 R3）', () => {
  const catalogRefs = assets.filter((a) => a.source.prompt?.ref?.type === 'repo-file' && a.source.prompt.ref.path === CATALOG);

  it('引用目錄的每一筆都指到產出該素材且附 prompt 的小節', () => {
    expect(catalogRefs.length).toBeGreaterThan(0);
    const bad = catalogRefs.flatMap((a) => {
      const problem = promptRefProblem(a.assetId, a.source.prompt.ref.anchor);
      return problem ? [`${a.assetId} → ${a.source.prompt.ref.anchor}：${problem}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('不再保留只憑整章推定的 catalog-heuristic', () => {
    expect(assets.filter((a) => a.source.prompt?.fidelity === 'catalog-heuristic').map((a) => a.assetId)).toEqual([]);
  });

  it('只把素材當參考圖、上傳底圖或沒有 prompt 的小節會被擋下', () => {
    // 上傳底圖：標題的「上傳」段落與 prompt 內文都有檔名，但產出是另一個檔。
    expect(promptRefProblem('exotic_flat_face:nose__standard__base', 'sec-87｜4. nose__standard__linework.jpg')).toMatch(/列為產出/);
    expect(promptRefProblem('exotic_flat_face:body_torso__chubby__fur_base', 'sec-87｜9. body_torso__chubby__mask_tabby_mackerel.jpg')).toMatch(/列為產出/);
    // 上傳欄位有檔名。
    expect(promptRefProblem('exotic_flat_face:eye_iris__standard__base', 'sec-313｜2-8-A｜側面眼睛虹膜底')).toMatch(/列為產出/);
    // 名稱只是另一個檔名的一部分。
    expect(promptRefProblem('exotic_flat_face:head__flat_face__fur_base', 'sec-331｜1-2-A｜')).toMatch(/列為產出/);
    // 有列出但沒有 prompt。
    expect(promptRefProblem('scene:ico_06_cat_paw', 'sec-230｜P-05｜')).toMatch(/沒有 prompt/);
    // 同一章的別個姿勢或別個圖層。
    expect(promptRefProblem('poses:body_torso__pose_sleep_curl__fur_base', 'sec-260｜8R-1-B｜')).toMatch(/列為產出/);
    expect(promptRefProblem('poses:body_torso__pose_sleep_curl__mask_starry_rare', 'sec-260｜9R-2-5｜')).toMatch(/列為產出/);
    // 整章引用。
    expect(promptRefProblem('exotic_flat_face:ANCHOR_01_master_grayscale_cat', 'sec-165')).toMatch(/整章/);
    expect(() => resolveBlock('sec-87｜不存在的項次')).toThrow(/唯一小節/);
  });
});
