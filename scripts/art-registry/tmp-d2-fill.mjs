// 一次性補缺紀錄（D2 對帳，2026-12-28）。未被任何程式匯入，不參與 build／check；
// 產出資料保存於 manual-overrides.json 與清冊。保留供外審追溯補缺規則，可於後續刪除。
// 注意：本檔的 prompt 規則已於 2026-12-28 由逐筆核對目錄原文的結果取代（整章引用與「查無檔名」的判定有誤），
// 不可再拿來重跑；prompt 現值以 manual-overrides.json 為準，由 tests/unit/asset-registry-prompt-ref.test.ts 守住。
// 當時用法：build-plan.mjs 在 loadManualCollections 之後呼叫 fillD2({ byCollection, repoRoot }) 跑一次 migrate。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CATALOG = 'docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md';
const TASK = 'SHINUAN-ART-REGISTRY-398';
const d2 = { type: 'po-decision', task: TASK, decision: 'D2' };
const ref = (anchor) => ({ type: 'repo-file', path: CATALOG, anchor });
const na = (reason) => ({ state: 'na', reason });
const unknown = (reason) => ({ state: 'unknown', reason });
const open = (v) => v?.state === 'unknown';

export function fillD2({ byCollection, repoRoot }) {
  const text = readFileSync(join(repoRoot, CATALOG), 'utf8');
  const sections = {};
  for (const part of text.split(/^(?=## )/m)) {
    const m = part.match(/^## [^、]+、#(\d+)/);
    if (m) sections[m[1]] = part;
  }
  const tool = (serviceDetail) => ({
    service: 'other',
    serviceDetail,
    model: unknown('未留存模型紀錄'),
    parameters: unknown('未留存生成參數'),
    basis: [d2],
  });

  for (const list of Object.values(byCollection)) {
    for (const e of list) {
      const file = e.output.file;
      const name = file.split('/').pop();
      const stem = name.replace(/\.[^.]+$/, '');
      const s = e.source;
      const isRive = file.endsWith('.riv');
      const isRefDir = file.startsWith('docs/art-references/');
      const isPreview = name === 'preview_01_cream.png' || name === 'shinuan_cat_core_idle_f000.png';
      let anchor = null;

      if (isRive || (isRefDir && isPreview)) {
        const why = isRive ? '非 AI 生圖：Rive 編輯器自製（D2 對帳）' : '非 AI 生圖：程式渲染截圖（D2 對帳）';
        if (open(s.prompt)) s.prompt = na(why);
        if (open(s.generator)) s.generator = na(why);
      } else {
        const earless = name.startsWith('side_head__normal_earless__');
        const furn = /^furn_(water_bowl__|food_bowl__|toy_ball_yarn)/.test(name);
        const emptyRoom = /^room_bg__(warm_day|cozy_night)_empty\./.test(name);

        if (open(s.generator)) {
          if (furn || earless) s.generator = tool('Antigravity image-generator（D2 對帳）');
          else if (emptyRoom) s.generator = tool('Gemini 網頁版，由 PO 生成（D2 對帳）');
          else if (isRefDir) s.generator = tool('Gemini 網頁版（Catalog 第九章 #127 記載由 PO 操作）');
        }

        if (open(s.prompt)) {
          if (earless) anchor = 'sec-371';
          else if (emptyRoom) anchor = 'sec-335';
          else if (/^room_bg__(father|litter|mother)_room\./.test(name)) anchor = 'sec-215';
          else if (name === 'room_bg__breeding_hub.png') anchor = 'sec-230';
          else if (file.startsWith('assets/scene/adoption-icons/')) anchor = 'sec-230';
          else if (file.startsWith('assets/scene/status-icons/') || file.startsWith('assets/scene/props/')) anchor = 'sec-165';
          else if (name === '01_adoption_select_parents_v2.png') anchor = 'sec-230';
          else if (name === '05_father_room_v1.png') anchor = 'sec-127-54';
          else if (name === '06_litter_room_v1.png') anchor = 'sec-127-53';
          else if (isRefDir) anchor = 'sec-127';
          else if (file.startsWith('assets/cats/')) {
            const hit = ['211', '165', '87'].find((n) => sections[n]?.includes(stem));
            if (hit) anchor = `sec-${hit}`;
            else s.prompt = unknown('Catalog 第七、八、十章查無寫明本檔檔名的 prompt 段落（D2 對帳後仍缺）');
          }
          if (anchor) s.prompt = { fidelity: 'catalog-heuristic', ref: ref(anchor) };
        }
      }

      const ai = s.origin === 'ai-generated';
      if (!ai && !isRive && !isRefDir) continue;
      let kind = 'account-plan';
      let summary = 'PO 2026-12-27 裁定：AI 生成圖以付費帳號產出，可商用';
      if (isRive) {
        kind = 'po-statement';
        summary = name.startsWith('databind_probe')
          ? 'PO 2026-12-27 裁定：Rive 編輯器自製；開發測試用，不上架'
          : 'PO 2026-12-27 裁定：Rive 編輯器自製；上線前須由付費 Rive 帳號無浮水印匯出';
      } else if (isRefDir) {
        kind = 'po-statement';
        summary = 'PO 2026-12-27 裁定：內部參考圖，不隨包上架';
      }
      const record = { kind, summary, ref: d2, recordedAt: '2026-12-27', capturedFrom: 'after-the-fact-statement', statedBy: 'PO' };
      const old = Array.isArray(e.license.evidence) ? e.license.evidence.filter((x) => !(x.ref?.task === TASK && x.ref?.decision === 'D2')) : [];
      e.license = { status: e.license.status === 'unknown' ? 'provisional' : e.license.status, evidence: [...old, record] };
    }
  }
}
