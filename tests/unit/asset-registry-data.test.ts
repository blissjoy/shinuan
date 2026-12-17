// SHINUAN-ART-DEV3（#272）S1｜登錄資料測試（T8 的 S1 部分）：真實 assets/registry 檔案的 schema、正規序列化、筆數與禁止項。
// 開發自測，不等於獨立 QA 驗收。
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCanonicalizer } from '../../scripts/art-registry/canonical-json.mjs';

const HEAVY_TIMEOUT = 120_000;
const ROOT = resolve(__dirname, '..', '..');
const REG = join(ROOT, 'assets', 'registry');

type Doc = { kind: string; collection?: string; assets?: any[] };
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
  it('每份檔案都通過 schema', () => {
    expect(docs.length).toBeGreaterThanOrEqual(9);
    for (const d of docs) {
      expect(validate(d.doc), `${d.rel}: ${JSON.stringify(validate.errors)?.slice(0, 400)}`).toBe(true);
    }
  });

  it('重新正規序列化後位元組相同', () => {
    for (const d of docs) expect(canon.serialize(d.doc), d.rel).toBe(d.raw);
  });

  it('筆數：204 正式 PNG ＋ 6 rive ＋ 6 參考圖 ＋ 2 字型 ＝ 218', () => {
    const collections = docs.filter((d) => d.doc.kind === 'collection');
    const all = collections.flatMap((d) => d.doc.assets ?? []);
    expect(all.length).toBe(218);
    const pngCollections = ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'scene'];
    const formalPng = collections.filter((d) => pngCollections.includes(d.doc.collection ?? '')).flatMap((d) => d.doc.assets ?? []);
    expect(formalPng.length).toBe(204);
    expect(formalPng.every((a) => a.classification === 'formal')).toBe(true);
    const count = (c: string) => collections.find((d) => d.doc.collection === c)?.doc.assets?.length;
    expect([count('rive'), count('art_references'), count('fonts')]).toEqual([6, 6, 2]);
  });

  it('assetId 全域唯一、不含 productionEligible、沒有 verified 授權與 approved／production 狀態', () => {
    const all = docs.filter((d) => d.doc.kind === 'collection').flatMap((d) => d.doc.assets ?? []);
    expect(new Set(all.map((a) => a.assetId)).size).toBe(all.length);
    for (const a of all) {
      expect('productionEligible' in a).toBe(false);
      expect(a.license.status).not.toBe('verified');
      expect(['approved', 'production']).not.toContain(a.status);
    }
  });
});
