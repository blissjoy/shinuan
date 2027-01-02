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
// D45 核准 110 筆（含 D32 12 張依 D46 補 prompt-record）；D47 依跨對話盤點與 PO 具名聲明再升格 659 筆正式 PNG（含 17 筆原 reserved）。
const D45_COUNT = 110;
const D46_COUNT = 12;
const D47_COUNT = 659;
const D48_COUNT = 21; // #434 batch-431-groom 三款理毛姿勢（face / chest / leg 各 7 張）
const D437_COUNT = 14; // #437 batch-437-shop 商店與背包美術（SHOP-01～SHOP-14，po-decisions D-437-09，basis 依 schema ^D[0-9]{1,3}$ 格式記為 D9）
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
    // 沒有 production；approved 為 D45（110）＋D47（659）＋D48（21）＋D-437-09（14）共 804 筆（全部正式 PNG＋音訊）；verified 授權為字型 2 筆（OFL 1.1）與 D45＋D47＋D48＋D-437-09 共 804 筆；provisional 僅剩 Rive 6 筆與參考圖 6 筆（共 12 筆）；reserved 為 0
    const dist = (key: (a: any) => string) => all.reduce((m: Record<string, number>, a) => ((m[key(a)] = (m[key(a)] ?? 0) + 1), m), {});
    const status = dist((a) => a.status);
    const d45 = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.basis?.some((b: any) => b.type === 'po-decision' && b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D45')));
    expect(d45).toHaveLength(D45_COUNT);
    expect(d45.every((a) => a.status === 'approved' && a.license.status === 'verified')).toBe(true);
    const d46 = d45.filter((a) => a.approvals.po.some((r: any) => r.basis?.some((b: any) => b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D46')));
    expect(d46).toHaveLength(D46_COUNT);
    expect(d46.every((a) => a.license.evidence.some((e: any) => e.kind === 'prompt-record' && e.ref.decision === 'D46' && e.statedBy === 'PO'))).toBe(true);
    const d47 = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.basis?.some((b: any) => b.type === 'po-decision' && b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D47')));
    expect(d47).toHaveLength(D47_COUNT);
    expect(d47.every((a) => a.status === 'approved' && a.license.status === 'verified')).toBe(true);
    const d48 = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.basis?.some((b: any) => b.type === 'po-decision' && b.task === 'SHINUAN-AUDIO-02' && b.decision === 'D48')));
    expect(d48).toHaveLength(D48_COUNT);
    expect(d48.every((a) => a.status === 'approved' && a.license.status === 'verified')).toBe(true);
    const d437 = all.filter((a) => Array.isArray(a.approvals.po) && a.approvals.po.some((r: any) =>
      r.basis?.some((b: any) => b.type === 'po-decision' && b.task === 'SHINUAN-SHOP-01' && b.decision === 'D9')));
    expect(d437).toHaveLength(D437_COUNT);
    expect(d437.every((a) => a.status === 'approved' && a.license.status === 'verified')).toBe(true);
    expect(status.approved ?? 0).toBe(D45_COUNT + D47_COUNT + D48_COUNT + D437_COUNT);
    expect(status.processed).toBe(8); // fonts 2 + rive 6
    expect(status.raw).toBe(6); // art_references 6
    expect(status.reserved ?? 0).toBe(0);
    const verified = all.filter((a) => a.license.status === 'verified');
    expect(verified.filter((a) => !d45.includes(a) && !d47.includes(a) && !d48.includes(a) && !d437.includes(a)).map((a) => a.assetId.split(':')[0])).toEqual(['fonts', 'fonts']);
    expect(verified).toHaveLength(2 + D45_COUNT + D47_COUNT + D48_COUNT + D437_COUNT);
    const provisional = all.filter((a) => a.license.status === 'provisional');
    expect(provisional).toHaveLength(12); // rive 6 + art_references 6
    expect(provisional.every((a) => a.assetId.startsWith('rive:') || a.assetId.startsWith('art_references:'))).toBe(true);
    expect(all.filter((a) => a.assetId.startsWith('pattern_masks:')).every((a) => a.license.status === 'verified')).toBe(true);
    // approved 的雜湊綁定必須等於目前 output.sha256（D13／D45／D46／D47）
    for (const a of all.filter((x) => x.status === 'approved')) {
      expect(a.approvals.po.some((r: any) => r.decision === 'approved' && r.boundSha256 === a.output.sha256 && r.assetVersion === a.version)).toBe(true);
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
