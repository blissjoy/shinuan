#!/usr/bin/env node
// #292 A-1｜依 assets/cats/side_rig/manifest.json 產生 side_rig 登錄冊，並登錄 #371 無耳頭兩張母片。
// 用法（Repo 根目錄）：node scripts/art-pipeline/register-side-rig.mjs [--verify]
// 逐張依賴（dependsOn）取自清冊的 sources；母片改版後雜湊不符會由 art:verify 擋下。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createCanonicalizer } from '../art-registry/canonical-json.mjs';
import { readPngHeader, sha256 } from './image-io.mjs';

const DATE = '2026-12-25';
const RIG = 'assets/cats/side_rig';
const REGISTRY = 'assets/registry';
const verify = process.argv.includes('--verify');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const canon = createCanonicalizer(json('docs/architecture/asset-registry.schema.json'));
const repoFile = (path) => ({ type: 'repo-file', path });
const na = (reason) => ({ state: 'na', reason });
const unknown = (reason) => ({ state: 'unknown', reason });

const sourceId = (rel) => rel.replace('/', ':').replace(/\.png$/, '');
const registries = Object.fromEntries(['side_walk', 'shared_variants', 'exotic_flat_face', 'poses', 'pattern_masks', 'limb_masks'].map((c) => [c, json(`${REGISTRY}/${c}.registry.json`)]));

/** 共同欄位。 */
const entry = (collection, file, sha, rest) => ({
  assetId: `${collection}:${file.replace(/\.png$/, '')}`,
  version: 1,
  status: 'processed',
  classification: 'formal',
  runtimeRef: { manifest: `assets/cats/${collection}/manifest.json`, keyField: 'file', key: file },
  output: { file: `assets/cats/${collection}/${file}`, sha256: sha },
  ...rest,
  history: na('首次納入資產登錄，沒有可回推的登錄前版本歷史'),
});
// 使用權依據為 ART-01 D9，與其他 AI 生成素材相同。
const license = (summary) => ({
  status: 'provisional',
  evidence: [{ kind: 'po-statement', summary, ref: { type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D9' }, recordedAt: DATE, capturedFrom: 'after-the-fact-statement', statedBy: 'PO' }],
});
const qa = unknown('本次入庫尚無獨立 QA 紀錄');

// ---- #371 無耳頭（正式母片，side_walk） ----
const RAW_SHA = json('scripts/art-pipeline/side-rig/earless-raw.json');
const walkManifest = json('assets/cats/side_walk/manifest.json');
for (const layer of ['fur_base', 'linework']) {
  const file = `side_head__normal_earless__${layer}.png`;
  const bytes = readFileSync(`assets/cats/side_walk/${file}`);
  const { width, height } = /** @type {NonNullable<ReturnType<typeof readPngHeader>>} */ (readPngHeader(bytes));
  const item = { file, partId: 'side_head', variantId: 'normal_earless', layer, width, height, bytes: bytes.length, sha256: sha256(bytes) };
  const at = walkManifest.files.findIndex((f) => f.file === file);
  if (at < 0) walkManifest.files.push(item);
  else walkManifest.files[at] = item;
  const rawSha = RAW_SHA[layer];
  const e = entry('side_walk', file, item.sha256, {
    source: {
      origin: 'ai-generated',
      rawPath: na(`公開 Repo 不寫本機路徑；原檔為素材批次 batch-292-stage3-variants 的 ${file}，以 rawSha256 核對`),
      rawSha256: rawSha,
      rawStage: 'generated-raw',
      prompt: unknown('逐張生圖提示詞未附於 Repo；需求全文見 Issue 371'),
      generator: unknown('逐張生圖服務與模型紀錄未取得'),
      references: unknown('逐張參考圖紀錄未取得'),
      retouch: unknown('未取得逐資產人工修圖紀錄'),
    },
    processing: [{
      stage: 'raw-to-output',
      tool: { name: 'import-side-earless', version: '1' },
      parameters: { values: { toneCurve: 'fur_base', edgeFeatherPx: 2, keepOutsideInkPx: 5 } },
      linkage: { method: 'reproducible-rerun', basis: [repoFile('scripts/art-pipeline/import-side-earless.mjs')] },
    }],
    dependsOn: na('原始生圖直接去背，沒有上游登錄資產'),
    license: license('PO 事後聲明：AI 生成素材的使用權依 ART-01 D9 記為暫定，條款版本、帳號方案與 Prompt 逐張紀錄尚未取得'),
    approvals: { qa, po: unknown('做法經 PO 目視核可（D-SW03-20、22，看的是試拼圖）；正式成品對照圖經 PO 目視核可（D-SW03-24），未逐檔核可') },
  });
  const assets = registries.side_walk.assets;
  const i = assets.findIndex((a) => a.assetId === e.assetId);
  if (i < 0) assets.push(e);
  // 同一輸出沿用現有登錄（含人工補登的 prompt／授權），不以產生值覆蓋。
  else if (assets[i].output.sha256 !== e.output.sha256) assets[i] = e;
}
walkManifest.filesCount = walkManifest.files.length;

// ---- side_rig ----
const rig = json(`${RIG}/manifest.json`);
const shaOf = new Map(Object.values(registries).flatMap((r) => r.assets.map((a) => [a.assetId, a.output.sha256])));
const assets = rig.files.map((f) => entry('side_rig', f.file, f.sha256, {
  source: {
    origin: unknown('由登錄在案的母片以程式換算而得（非另行生圖或手繪）；schema 無程序化來源類別'),
    rawPath: na('沒有外部原圖，全部輸入為 dependsOn 所列母片'),
    rawSha256: na('沒有外部原圖，全部輸入為 dependsOn 所列母片'),
    rawStage: na('沒有外部原圖'),
    prompt: na('程式換算，無生圖提示詞'),
    generator: na('程式換算，無生成式模型'),
    references: na('全部輸入為 dependsOn 所列母片'),
    retouch: na('程式換算，無人工修圖'),
  },
  processing: [{
    stage: 'build',
    tool: { name: 'build-side-rig', version: rig.pipelineVersion },
    parameters: { values: { layout: 'scripts/art-pipeline/side-rig/layout.mjs' } },
    linkage: { method: 'reproducible-rerun', basis: [repoFile('scripts/art-pipeline/build-side-rig.mjs')] },
  }],
  dependsOn: f.sources.map((s) => {
    const assetId = sourceId(s);
    const bound = shaOf.get(assetId);
    if (!bound) throw new Error(`母片未登錄：${assetId}`);
    return { assetId, relation: 'base-layer', boundSha256: bound };
  }),
  license: license('衍生自母片，使用權同母片：依 ART-01 D9 記為暫定，條款版本、帳號方案與 Prompt 逐張紀錄尚未取得'),
  approvals: { qa, po: unknown('做法與座標經 PO 目視核可（D-SW03-19、21、22、23）；正式成品對照圖經 PO 目視核可（D-SW03-24），未逐檔核可') },
}));

// ---- 換版（ART-01-23）：輸出雜湊改變時版本加一並保留前版；未改變則沿用現有版本與歷史 ----
const REBUILD = {
  retiredAt: '2026-12-28',
  reason: '正面虎斑後腿母片補花紋（#265）後由母片重建，保留前版 SHA-256 供追溯。',
  basis: [{ type: 'po-decision', task: 'SHINUAN-ART-08-265', decision: 'D2' }],
};
const previous = existsSync(`${REGISTRY}/side_rig.registry.json`) ? json(`${REGISTRY}/side_rig.registry.json`).assets : [];
const previousById = new Map(previous.map((a) => [a.assetId, a]));
for (const e of assets) {
  const old = previousById.get(e.assetId);
  if (!old) continue;
  const changed = old.output.sha256 !== e.output.sha256;
  if (!changed && old.version === 1) continue;
  e.version = changed ? old.version + 1 : old.version;
  e.history = changed ? [...(Array.isArray(old.history) ? old.history : []), { version: old.version, sha256: old.output.sha256, ...REBUILD }] : old.history;
  e.approvals.po = changed ? unknown('母片換版後重建（#265），PO 尚未逐檔目視側面成品') : old.approvals.po;
}

const out = {
  'assets/cats/side_walk/manifest.json': `${JSON.stringify(walkManifest, null, 2)}\n`.replace(/\n/g, '\r\n'),
  [`${REGISTRY}/side_walk.registry.json`]: canon.serialize(registries.side_walk),
  [`${REGISTRY}/side_rig.registry.json`]: canon.serialize({ kind: 'collection', registrySchemaVersion: 1, collection: 'side_rig', runtimeManifest: `${RIG}/manifest.json`, assets }),
};
for (const [file, text] of Object.entries(out)) {
  if (!verify) writeFileSync(file, text);
  else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) throw new Error(`登錄冊與現況不符：${file}`);
}
process.stdout.write(`${verify ? '相符' : '已更新'}：side_rig ${assets.length} 筆、side_walk ${walkManifest.filesCount} 檔\n`);
