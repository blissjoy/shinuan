// SHINUAN-ART-DEV1（#270）美術資產登錄冊 JSON Schema 驗證入口。
// 以 ajv Draft 2020-12（allErrors、strict）載入 docs/architecture/asset-registry.schema.json，
// 逐檔驗證 tests/fixtures/asset-registry/ 下的 valid／invalid／dev2-only 樣例。
// dev2-only 為「schema 通過、但須由 DEV-2 程式（#271）才能擋下」的樣例，此處只驗 schema 通過。

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SCHEMA_PATH = join(REPO_ROOT, 'docs', 'architecture', 'asset-registry.schema.json');
const FIXTURE_ROOT = join(REPO_ROOT, 'tests', 'fixtures', 'asset-registry');

interface ExpectedError {
  /** 實際錯誤的 instancePath 須與此完全相同。 */
  instancePath: string;
  /** 同一 instancePath 的錯誤須有此 keyword。 */
  keyword: string;
  /** keyword 為 required 時，可指定缺少的屬性名稱（params.missingProperty）。 */
  missingProperty?: string;
  /** 可指定錯誤的 schemaPath 結尾，用來分辨同一位置、同一 keyword 的不同條件。 */
  schemaPathSuffix?: string;
}

/** AI 產圖授權證據四類，順序與 schema 內 evidence 的 allOf 索引一致。 */
const AI_EVIDENCE_KINDS = ['terms-version', 'account-plan', 'generation-date', 'prompt-record'] as const;
const aiEvidenceSuffix = (i: number): string => `/license/properties/evidence/allOf/${i}/contains`;

/** 48 份 invalid 的預期（依各檔 notes 與設計 §9、§18）。 */
const INVALID_EXPECTED: Record<string, ExpectedError | ExpectedError[]> = {
  'i01-production-eligible-true.json': { instancePath: '/assets/0/productionEligible', keyword: 'false schema' },
  'i02-production-eligible-false.json': { instancePath: '/assets/0/productionEligible', keyword: 'false schema' },
  'i03-empty-string.json': { instancePath: '/assets/0/source/rawSha256', keyword: 'pattern' },
  'i04-null-value.json': { instancePath: '/assets/0/source/rawPath', keyword: 'type' },
  'i05-missing-license.json': { instancePath: '/assets/0', keyword: 'required', missingProperty: 'license' },
  'i06-empty-array.json': { instancePath: '/assets/0/dependsOn', keyword: 'minItems' },
  'i07-marker-without-reason.json': { instancePath: '/assets/0/source/retouch', keyword: 'required' },
  'i08-marker-bad-state.json': { instancePath: '/assets/0/source/prompt/state', keyword: 'enum' },
  'i09-rawpath-user-dir.json': { instancePath: '/assets/0/source/rawPath', keyword: 'not' },
  'i10-rawpath-unc.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i11-rawpath-device-namespace.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i12-rawpath-drive-relative.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i13-rawpath-ads.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i14-rawpath-reserved-name.json': { instancePath: '/assets/0/source/rawPath', keyword: 'not' },
  'i15-rawpath-short-name.json': { instancePath: '/assets/0/source/rawPath', keyword: 'not' },
  'i16-rawpath-trailing-dot.json': { instancePath: '/assets/0/source/rawPath', keyword: 'not' },
  'i17-rawpath-trailing-space.json': { instancePath: '/assets/0/source/rawPath', keyword: 'not' },
  'i18-rawpath-nul.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i19-rawpath-posix-home.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i20-rawpath-forward-slash.json': { instancePath: '/assets/0/source/rawPath', keyword: 'pattern' },
  'i21-output-file-absolute.json': { instancePath: '/assets/0/output/file', keyword: 'pattern' },
  'i22-output-file-dotdot.json': { instancePath: '/assets/0/output/file', keyword: 'pattern' },
  'i23-manifest-posix-absolute.json': { instancePath: '/assets/0/runtimeRef/manifest', keyword: 'pattern' },
  'i24-license-verified-incomplete.json': [
    // 樣例只提供 terms-version，缺 account-plan、generation-date、prompt-record 三類，須逐類命中。
    { instancePath: '/assets/0/license/evidence', keyword: 'contains', schemaPathSuffix: aiEvidenceSuffix(1) },
    { instancePath: '/assets/0/license/evidence', keyword: 'contains', schemaPathSuffix: aiEvidenceSuffix(2) },
    { instancePath: '/assets/0/license/evidence', keyword: 'contains', schemaPathSuffix: aiEvidenceSuffix(3) },
    { instancePath: '/assets/0/license/evidence/0', keyword: 'required', missingProperty: 'statedBy' },
    { instancePath: '/assets/0/license/evidence/1/ref/type', keyword: 'enum' },
  ],
  'i25-approved-without-po.json': { instancePath: '/assets/0/approvals/po', keyword: 'type' },
  'i26-legacy-without-block.json': { instancePath: '/assets/0', keyword: 'required', missingProperty: 'legacy' },
  'i27-reserved-block-wrong-status.json': { instancePath: '/assets/0', keyword: 'not' },
  'i28-launcher-icon.json': { instancePath: '/collection', keyword: 'enum' },
  'i29-assetid-collection-mismatch.json': { instancePath: '/assets/0/assetId', keyword: 'pattern' },
  'i30-safetext-absolute-path.json': { instancePath: '/assets/0/source/prompt/reason', keyword: 'not' },
  'i31-uppercase-sha256.json': { instancePath: '/assets/0/output/sha256', keyword: 'pattern' },
  'i32-version2-without-history.json': { instancePath: '/assets/0/history', keyword: 'type' },
  'i33-approver-not-po.json': { instancePath: '/assets/0/approvals/po/0/approver', keyword: 'const' },
  'i34-formal-without-runtimeref.json': { instancePath: '/assets/0/runtimeRef', keyword: 'required' },
  'i35-dropbox-relative-removed.json': { instancePath: '/assets/0/source/references/0/type', keyword: 'const' },
  'i36-after-the-fact-without-statedby.json': { instancePath: '/assets/0/license/evidence/0', keyword: 'required' },
  'i37-after-the-fact-url-ref.json': { instancePath: '/assets/0/license/evidence/0/ref/type', keyword: 'enum' },
  'i38-statedby-on-archived-copy.json': { instancePath: '/assets/0/license/evidence/0', keyword: 'not' },
  'i39-antigravity-model-unknown.json': { instancePath: '/assets/0/source/generator/model', keyword: 'type' },
  'i40-gemini-web-without-d9.json': { instancePath: '/assets/0/source/generator/basis', keyword: 'contains' },
  'i41-repo-file-into-evidence-dir.json': { instancePath: '/assets/0/source/prompt/ref/type', keyword: 'const' },
  'i42-processing-without-linkage.json': { instancePath: '/assets/0/processing/0', keyword: 'required' },
  'i43-evidence-secret-findings.json': { instancePath: '/files/0/secretScan/result', keyword: 'const' },
  'i44-evidence-outside-dir.json': { instancePath: '/files/0/file', keyword: 'pattern' },
  'i45-evidence-sourcepath-dotdot.json': { instancePath: '/files/0/sourcePath', keyword: 'not' },
  'i46-third-party-verified-without-license-text.json': { instancePath: '/assets/0/license/evidence', keyword: 'contains' },
  'i47-index-without-coverage.json': { instancePath: '/collections/0', keyword: 'required' },
  'i48-generator-service-free-text.json': { instancePath: '/assets/0/source/generator/service', keyword: 'enum' },
};

const ajv = new Ajv2020({ allErrors: true, strict: true });
const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')) as object;
const validate = ajv.compile(schema);

function listJson(sub: string): string[] {
  return readdirSync(join(FIXTURE_ROOT, sub))
    .filter((f) => f.endsWith('.json'))
    .sort();
}

function loadFixture(sub: string, file: string): unknown {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, sub, file), 'utf8'));
}

describe('asset-registry schema（ajv Draft 2020-12，strict）', () => {
  it('fixtures 數量為 valid 12、invalid 48、dev2-only 10', () => {
    expect(listJson('valid')).toHaveLength(12);
    expect(listJson('invalid')).toHaveLength(48);
    expect(listJson('dev2-only')).toHaveLength(10);
  });

  describe('valid 全部通過', () => {
    for (const file of listJson('valid')) {
      it(file, () => {
        const ok = validate(loadFixture('valid', file));
        expect(ok, JSON.stringify(validate.errors)).toBe(true);
      });
    }
  });

  describe('dev2-only 通過 schema（須由 DEV-2 程式才能擋下）', () => {
    for (const file of listJson('dev2-only')) {
      it(file, () => {
        const ok = validate(loadFixture('dev2-only', file));
        expect(ok, JSON.stringify(validate.errors)).toBe(true);
      });
    }
  });

  describe('invalid 全部失敗，且錯誤位置與關鍵字符合預期', () => {
    it('預期表與 invalid 資料夾檔名一致', () => {
      expect(Object.keys(INVALID_EXPECTED).sort()).toEqual(listJson('invalid'));
    });

    for (const file of listJson('invalid')) {
      it(file, () => {
        const expected = INVALID_EXPECTED[file];
        expect(expected, `預期表缺少 ${file}`).toBeDefined();
        const ok = validate(loadFixture('invalid', file));
        expect(ok).toBe(false);
        const errors = validate.errors ?? [];
        const summary = [...new Set(errors.map((e) => `${e.instancePath}｜${e.keyword}`))];
        for (const exp of Array.isArray(expected) ? expected : [expected!]) {
          const hit = errors.some(
            (e) =>
              e.instancePath === exp.instancePath &&
              e.keyword === exp.keyword &&
              (exp.missingProperty === undefined ||
                (e.params as { missingProperty?: string }).missingProperty === exp.missingProperty) &&
              (exp.schemaPathSuffix === undefined || e.schemaPath.endsWith(exp.schemaPathSuffix)),
          );
          expect(
            hit,
            `預期 ${exp.instancePath}｜${exp.keyword}${exp.missingProperty ? `（${exp.missingProperty}）` : ''}${exp.schemaPathSuffix ? `（${exp.schemaPathSuffix}）` : ''}，實際 ${summary.join(' ; ')}`,
          ).toBe(true);
        }
      });
    }
  });

  describe('AI 產圖授權證據四類各自必備（由 valid 樣例逐類移除）', () => {
    const BASE = 'license-verified-after-the-fact.registry.json';
    type Evidence = { kind?: string };
    type Registry = { assets: { license: { evidence: Evidence[] } }[] };

    it('基準樣例四類齊全且通過', () => {
      const base = loadFixture('valid', BASE) as Registry;
      expect(base.assets[0]!.license.evidence.map((e) => e.kind)).toEqual([...AI_EVIDENCE_KINDS]);
      expect(validate(base), JSON.stringify(validate.errors)).toBe(true);
    });

    AI_EVIDENCE_KINDS.forEach((kind, i) => {
      it(`缺 ${kind} 時失敗，且只命中該類的 contains`, () => {
        const reg = loadFixture('valid', BASE) as Registry;
        const asset = reg.assets[0]!;
        asset.license.evidence = asset.license.evidence.filter((e) => e.kind !== kind);
        expect(validate(reg)).toBe(false);
        const containsErrors = (validate.errors ?? []).filter(
          (e) => e.instancePath === '/assets/0/license/evidence' && e.keyword === 'contains',
        );
        const hits = AI_EVIDENCE_KINDS.map((_, j) => containsErrors.some((e) => e.schemaPath.endsWith(aiEvidenceSuffix(j))));
        expect(hits, JSON.stringify(containsErrors.map((e) => e.schemaPath))).toEqual(
          AI_EVIDENCE_KINDS.map((_, j) => j === i),
        );
      });
    });
  });

  describe('有 PNG 清冊的集合都受集合規則約束', () => {
    const collections = (JSON.parse(readFileSync(join(REPO_ROOT, 'assets/registry/index.json'), 'utf8')) as { collections: { collection: string; registryFile: string; runtimeManifest: unknown }[] }).collections
      .filter((c) => typeof c.runtimeManifest === 'string' && c.collection !== 'rive');
    const load = (file: string) => {
      const doc = JSON.parse(readFileSync(join(REPO_ROOT, file), 'utf8')) as { runtimeManifest: unknown; assets: { assetId: string }[] };
      return { ...doc, assets: doc.assets.slice(0, 1) };
    };

    it('包含 side_rig', () => expect(collections.map((c) => c.collection)).toContain('side_rig'));

    it.each(collections)('$collection：清冊不可用標記代替，assetId 前綴須與集合相同', ({ collection, registryFile }) => {
      const doc = load(registryFile);
      expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
      expect(validate({ ...doc, runtimeManifest: { state: 'na', reason: '測試用標記' } })).toBe(false);
      const other = collection === 'poses' ? 'scene' : 'poses';
      expect(validate({ ...doc, assets: doc.assets.map((a) => ({ ...a, assetId: a.assetId.replace(/^[^:]+/, other) })) })).toBe(false);
    });
  });
});
