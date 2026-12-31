// SHINUAN-ART-DEV3（#272）S1／S4b｜登錄資料測試（T8）：真實 assets/registry 檔案的 schema、正規序列化、筆數與禁止項；
// S4b 補段：不得殘留 S1 初始匯入占位、dependsOn 目標存在且不指向自身。
// 開發自測，不等於獨立 QA 驗收。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCanonicalizer } from '../../scripts/art-registry/canonical-json.mjs';

const HEAVY_TIMEOUT = 120_000;
const ROOT = resolve(__dirname, '..', '..');
const REG = join(ROOT, 'assets', 'registry');

type Doc = { kind: string; collection?: string; assets?: any[] };
const AUDIO_COUNT = 15; // #418 配樂 2、道具 5、貓聲 8
// D45 核准 110 筆；其中 D32 的 12 張切圖依 D46 以母合圖指令紀錄補 prompt-record 後升格。
const D45_COUNT = 110;
const D46_COUNT = 12;
let schema: any;
let validate: any;
let canon: any;
const docs: { rel: string; raw: string; doc: Doc }[] = [];

function listJson(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...listJson(join(dir, e.name), rel));
    else if (e.name.endsWith('.json')) out.push(rel);
  }
  return out.sort();
}

beforeAll(() => {
  schema = JSON.parse(readFileSync(join(ROOT, 'docs/architecture/asset-registry.schema.json'), 'utf8'));
  validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);
  canon = createCanonicalizer(schema);
  for (const rel of listJson(REG)) {
    const raw = readFileSync(join(REG, rel), 'utf8');
    docs.push({ rel, raw, doc: JSON.parse(raw) });
  }
}, HEAVY_TIMEOUT);


describe('assets/registry 資料（T8 S1 部分）', () => {
  it('重建清冊時保留所有集合及人工維護的音訊', () => {
    const read = (file: string) => JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
    const curated = read('scripts/art-registry/curated-sources.json');
    const overrides = read('scripts/art-registry/manual-overrides.json');
    expect(curated.index).toEqual(read('assets/registry/index.json'));
    expect(overrides.manualCollections).toContain('audio');
  });

  it('每份檔案都通過 schema', () => {
    expect(docs.length).toBeGreaterThanOrEqual(9);
    for (const d of docs) {
      expect(validate(d.doc), `${d.rel}: ${JSON.stringify(validate.errors)?.slice(0, 400)}`).toBe(true);
    }
  }, HEAVY_TIMEOUT);

  it('重新正規序列化後位元組相同', () => {
    for (const d of docs) expect(canon.serialize(d.doc), d.rel).toBe(d.raw);
  }, HEAVY_TIMEOUT);

  it('筆數：八份正式 PNG 清冊、rive、參考圖與字型及音訊總數', () => {
    const collections = docs.filter((d) => d.doc.kind === 'collection');
    const all = collections.flatMap((d) => d.doc.assets ?? []);
    const index = JSON.parse(readFileSync(join(ROOT, 'assets/registry/index.json'), 'utf8'));
    const pngCollections = ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'side_walk', 'side_rig', 'scene'];
    const formalPng = collections.filter((d) => pngCollections.includes(d.doc.collection ?? '')).flatMap((d) => d.doc.assets ?? []);

    const runtimeCount = index.collections.filter((c: any) => pngCollections.includes(c.collection)).reduce((sum: number, c: any) => {
      const m = JSON.parse(readFileSync(join(ROOT, c.runtimeManifest), 'utf8'));
      return sum + (m.files ?? m.assets ?? []).length;
    }, 0);
    expect(formalPng.length).toBe(runtimeCount);
    expect(formalPng.length).toBeGreaterThan(204);
    expect(all.length).toBe(formalPng.length + 14 + AUDIO_COUNT);
    expect(formalPng.every((a) => a.classification === 'formal')).toBe(true);
    const count = (c: string) => collections.find((d) => d.doc.collection === c)?.doc.assets?.length;
    expect(count('audio')).toBe(AUDIO_COUNT);
    expect([count('rive'), count('art_references'), count('fonts')]).toEqual([6, 6, 2]);
  }, HEAVY_TIMEOUT);

  it('assetId 全域唯一、不含 productionEligible、S2b 後的狀態與授權分布', () => {
    const all = docs.filter((d) => d.doc.kind === 'collection').flatMap((d) => d.doc.assets ?? []);
    expect(new Set(all.map((a) => a.assetId)).size).toBe(all.length);
    for (const a of all) expect('productionEligible' in a).toBe(false);
    // 沒有 production；approved 為 D13 的 poses 加上 SHINUAN-AUDIO-02 D45 的 110 筆；verified 授權為字型 2 筆（OFL 1.1）與 D45 的 110 筆；reserved 17 張（D8；逗貓棒已於 #395 接線，cozy_night 背景與 D32 的 11 張依 D45／D46 升格）
    const dist = (key: (a: any) => string) => all.reduce((m: Record<string, number>, a) => ((m[key(a)] = (m[key(a)] ?? 0) + 1), m), {});
    const status = dist((a) => a.status);
    const patternMaskCount = all.filter((a) => a.assetId.startsWith('pattern_masks:')).length;
    const staleD13Count = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.decision === 'approved' && typeof r.boundSha256 === 'string' &&
      r.basis?.some((b: any) => b.type === 'po-decision' && b.decision === 'D13') &&
      r.boundSha256 !== a.output.sha256
    )).length;
    const d45 = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.basis?.some((b: any) => b.type === 'po-decision' && b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D45')));
    expect(d45).toHaveLength(D45_COUNT);
    expect(d45.every((a) => a.status === 'approved' && a.license.status === 'verified')).toBe(true);
    const d46 = d45.filter((a) => a.approvals.po.some((r: any) => r.basis?.some((b: any) => b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D46')));
    expect(d46).toHaveLength(D46_COUNT);
    expect(d46.every((a) => a.license.evidence.some((e: any) => e.kind === 'prompt-record' && e.ref.decision === 'D46' && e.statedBy === 'PO'))).toBe(true);
    expect(status.approved ?? 0).toBe(21 - staleD13Count + D45_COUNT);
    expect(status.processed).toBe(161 + 28 + 31 + 31 + 7 + 32 + 7 + 2 + 325 + 3 + 2 + 1 + 1 + 4 + 1 + patternMaskCount + staleD13Count + 8 + AUDIO_COUNT - 98); // + 8 為 #421 不新鮮碗內容疊圖 8 張；- 98 為 D45／D46 由 processed 升 approved
    expect(status.raw).toBe(6);
    expect(status.reserved).toBe(17);
    expect(all.filter((a) => a.status === 'approved' && !d45.includes(a)).every((a) => a.assetId.startsWith('poses:'))).toBe(true);
    const verified = all.filter((a) => a.license.status === 'verified');
    expect(verified.filter((a) => !d45.includes(a)).map((a) => a.assetId.split(':')[0])).toEqual(['fonts', 'fonts']);
    expect(verified).toHaveLength(2 + D45_COUNT);
    expect(all.filter((a) => a.license.status === 'provisional')).toHaveLength(204 + 28 + 31 + 31 + 7 + 32 + 7 + 2 + 325 + 3 + 2 + 1 + 4 + 1 + patternMaskCount + 6 + 6 + 8 + AUDIO_COUNT - D45_COUNT); // #421 不新鮮碗內容疊圖 8 張比照同一暫定授權；#419 貓砂鏟圖示 1 張比照同一暫定授權；#411 貓砂盆 4 態比照同一暫定授權；#404 領養完成圖 1 張（PO 付費自製）比照同一暫定授權； #395 倒掉圖示 2 張比照同一暫定授權； #398 D2（PO 2026-12-27）：花色遮罩、Rive 6、參考圖 6 由 unknown 補記為 provisional；#370 小貓門與小房子 3 張比照同一暫定授權；#371 無耳圓頭 2 張與 #292 side_rig 325 張比照同一暫定授權；#347 房間生活道具 7 張比照同一暫定授權；#331 side_walk 變體 32 張比照同一暫定授權；#335 房間背景與家具 7 張比照同一暫定授權； 階段 2 新增 31 張 mask 比照同一暫定授權；#316 side_walk stage1 31 張（poses +8、side_walk +23）比照同一暫定授權；#262 PR-B 新姿勢 28 張比照 ART-01 D9 暫定授權（D-262-08）
    expect(all.filter((a) => a.assetId.startsWith('pattern_masks:')).every((a) => a.license.status === 'provisional')).toBe(true);
    // approved 的雜湊綁定必須等於目前 output.sha256（D13）
    for (const a of all.filter((x) => x.status === 'approved')) {
      expect(a.approvals.po.some((r: any) => r.decision === 'approved' && r.boundSha256 === a.output.sha256)).toBe(true);
    }
  }, HEAVY_TIMEOUT);


  it('pattern_masks：逐筆輸出雜湊、runtimeRef 與 referenceFurBase 雜湊綁定一致', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'assets/cats/pattern_masks/manifest.json'), 'utf8'));
    const collection = docs.find((d) => d.doc.kind === 'collection' && d.doc.collection === 'pattern_masks')?.doc;
    expect(collection).toBeDefined();
    expect(collection!.assets).toHaveLength(manifest.files.length);
    const all = docs.filter((d) => d.doc.kind === 'collection').flatMap((d) => d.doc.assets ?? []);
    const byFile = new Map(all.map((a) => [a.output.file, a]));
    for (const item of manifest.files) {
      const file = `assets/cats/pattern_masks/${item.file}`;
      const asset = byFile.get(file);
      expect(asset, file).toBeDefined();
      expect(asset.output.sha256).toBe(item.sha256);
      expect(asset.runtimeRef).toEqual({ manifest: 'assets/cats/pattern_masks/manifest.json', keyField: 'file', key: item.file });
      const base = byFile.get(item.referenceFurBase);
      expect(base, item.referenceFurBase).toBeDefined();
      expect(base.output.sha256).toBe(item.referenceSha256);
      expect(asset.dependsOn).toEqual([{ assetId: base.assetId, relation: 'reference-fur-base', boundSha256: item.referenceSha256 }]);
    }
  }, HEAVY_TIMEOUT);

  it('S4b：不殘留「S1 初始匯入尚未取證」占位', () => {
    const pending = JSON.parse(readFileSync(join(ROOT, 'scripts/art-registry/curated-sources.json'), 'utf8')).s4b.pendingReason as string;
    expect(pending).toContain('S1 初始匯入尚未取證');
    const hits: string[] = [];
    const walk = (o: any, path: string) => {
      if (!o || typeof o !== 'object') return;
      if (typeof o.reason === 'string' && o.reason.includes('S1 初始匯入尚未取證')) hits.push(path);
      for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    };
    for (const d of docs) walk(d.doc, d.rel);
    expect(hits).toEqual([]);
  }, HEAVY_TIMEOUT);

  it('S4b：dependsOn 目標存在、不指向自身、無重複', () => {
    const all = docs.filter((d) => d.doc.kind === 'collection').flatMap((d) => d.doc.assets ?? []);
    const ids = new Set(all.map((a) => a.assetId));
    let edges = 0;
    for (const a of all) {
      if (!Array.isArray(a.dependsOn)) continue;
      const seen = new Set<string>();
      for (const dep of a.dependsOn) {
        edges++;
        expect(ids.has(dep.assetId), `${a.assetId} → ${dep.assetId}`).toBe(true);
        expect(dep.assetId).not.toBe(a.assetId);
        const key = `${dep.assetId}|${dep.relation}`;
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
    }
    expect(edges).toBeGreaterThan(0);
  }, HEAVY_TIMEOUT);

  it('全部條目的 output.sha256 與 repo 實檔位元組雜湊一致（預審 R1 N9）', () => {
    const all = docs.filter((d) => d.doc.kind === 'collection').flatMap((d) => d.doc.assets ?? []);
    expect(all.length).toBeGreaterThan(218);
    const bad: string[] = [];
    for (const a of all) {
      const actual = createHash('sha256').update(readFileSync(join(ROOT, a.output.file))).digest('hex');
      if (actual !== a.output.sha256) bad.push(a.assetId);
    }
    expect(bad).toEqual([]);
  }, HEAVY_TIMEOUT);
});

describe('assets/registry 覆蓋（#398：新素材沒有清冊紀錄就失敗）', () => {
  it('repo 內每個美術／字型／音效檔都有登錄冊條目', () => {
    // 含尚未加入 Git 的新檔；被 .gitignore 排除的建置產物不列入。
    const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '.', ':(exclude)docs/PO-step-by-step/**'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    })
      .split('\0')
      .filter((f) => /\.(png|jpe?g|webp|gif|svg|riv|ttf|otf|wav|mp3|ogg)$/i.test(f));
    const registered = new Set(docs.flatMap((d) => d.doc.assets ?? []).map((a) => a.output.file));
    const excluded = [
      /^tests\/fixtures\//, // 測試用假圖
      /^apps\/[^/]+\/android\/app\/src\/main\/res\/mipmap-[^/]+\/[^/]+\.png$/, // index.json exclusions（ART-01 D12）
      /^docs\/art-references\/[^/]+\.jpg$/, // D4 R2-Q1：JPG 參考照不收
    ];
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((f) => !excluded.some((re) => re.test(f)) && !registered.has(f))).toEqual([]);
  }, HEAVY_TIMEOUT);
});
