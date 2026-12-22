// SHINUAN-ART-INTAKE-01（#179）PR-2｜B 組 Phase C 6 品種模組零件（shared_variants）入庫清冊驗證。
// 只驗 Repo 內一致（manifest 為基準）；不讀取 Dropbox 路徑。期望清冊於本檔獨立推導，不匯入 intake.mjs。

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BODY_TRAITS,
  EARS_TRAITS,
  EYES_TRAITS,
  HEAD_TRAITS,
  TAIL_TRAITS,
} from '../../packages/contracts/src/index';
import { contentBBox } from '../../scripts/art-pipeline/algorithms.mjs';
import { OUTPUT_NAME_PATTERN, SECTION1_ANCHORS, targetAnchorFor } from '../../scripts/art-pipeline/catalog.mjs';
import { decodeImage, readPngHeader, sha256 } from '../../scripts/art-pipeline/image-io.mjs';

/** PO D12：這兩件 targetAnchor.placement 記 in_place（本單未平移）；其餘 83 件與 targetAnchorFor 深度相等。 */
const D12_IN_PLACE_IDS = ['mouth_expr__hiss_angry__linework', 'mouth_expr__yawn__linework'];

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const repaired: Record<string, [string, string]> = JSON.parse(
  readFileSync(join(REPO_ROOT, 'scripts/art-pipeline/calico-shared-hashes.json'), 'utf8'),
);
const DIR = join(REPO_ROOT, 'assets', 'cats', 'shared_variants');
const EXOTIC_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');

interface ExpectedEntry {
  id: string;
  part: string;
  variant: string;
  layer: string;
  split: 'pair' | 'none';
  index?: 0 | 1;
  sourceName: string;
  batch: string;
}

const LAYERS = ['fur_base', 'linework'] as const;

// 本單用到的形狀 variant（取自 contracts 列舉中的值）
const EAR_VARIANTS = ['folded_tip', 'pointed_medium', 'tufted_large'] as const;
const EYE_VARIANTS = ['almond', 'droopy_cute'] as const;
const TAIL_VARIANTS = ['fluffy_plume', 'kinked_kirin', 'long_straight'] as const;
const HEAD_VARIANTS = ['standard_round', 'chubby_round', 'square_muzzle'] as const;
const BODY_VARIANTS = ['normal', 'short_legs', 'large_fluffy', 'giant_fluffy'] as const;
const BODY_MASKS = ['mask_tabby_mackerel', 'mask_bicolor_tuxedo', 'mask_calico_patch_a', 'mask_calico_patch_b', 'mask_starry_rare'] as const;

function deriveExpected(): ExpectedEntry[] {
  const list: ExpectedEntry[] = [];
  const addPair = (pairPart: string, outParts: [string, string], variant: string, layer: string, batch: string) => {
    const sourceName = `${pairPart}__${variant}__${layer}.png`;
    outParts.forEach((part, index) => {
      list.push({
        id: `${part}__${variant}__${layer}`,
        part,
        variant,
        layer,
        split: 'pair',
        index: index as 0 | 1,
        sourceName,
        batch,
      });
    });
  };
  const addSingle = (part: string, variant: string, layer: string, batch: string) => {
    list.push({
      id: `${part}__${variant}__${layer}`,
      part,
      variant,
      layer,
      split: 'none',
      sourceName: `${part}__${variant}__${layer}.png`,
      batch,
    });
  };
  for (const v of EAR_VARIANTS) for (const l of LAYERS) addPair('ear_pair', ['ear_L', 'ear_R'], v, l, 'batch-03');
  for (const v of EYE_VARIANTS) addPair('eye_socket', ['eye_socket_L', 'eye_socket_R'], v, 'linework', 'batch-04');
  for (const v of TAIL_VARIANTS) for (const l of LAYERS) addSingle('tail', v, l, 'batch-04');
  for (const v of HEAD_VARIANTS) for (const l of LAYERS) addSingle('head', v, l, 'batch-05');
  for (const v of BODY_VARIANTS) for (const l of LAYERS) addSingle('body_torso', v, l, 'batch-05');
  for (const l of LAYERS) {
    addPair('arm_pair', ['arm_L', 'arm_R'], 'short_legs', l, 'batch-05');
    addPair('leg_pair', ['leg_L', 'leg_R'], 'short_legs', l, 'batch-05');
  }
  addSingle('eyelid_expr', 'sleepy_half', 'linework', 'batch-05');
  addSingle('mouth_expr', 'hiss_angry', 'linework', 'batch-05');
  addSingle('mouth_expr', 'yawn', 'linework', 'batch-262'); // #262 PR-A 重畫 v4（#306）
  // batch-06 花色遮罩（#213）：頭型 3 款 × 6 花色、體型 4 款 × 5 花色（無 colorpoint）
  for (const v of HEAD_VARIANTS) for (const m of ['mask_colorpoint', ...BODY_MASKS]) addSingle('head', v, m, 'batch-06');
  for (const v of BODY_VARIANTS) for (const m of BODY_MASKS) addSingle('body_torso', v, m, 'batch-06');
  return list;
}

const EXPECTED = deriveExpected();
const EXPECTED_BY_ID = new Map(EXPECTED.map((e) => [e.id, e]));

const manifestText = readFileSync(join(DIR, 'manifest.json'), 'utf8');
const manifest = JSON.parse(manifestText) as {
  schemaVersion: number;
  task: string;
  pipelineVersion: string;
  canvas: unknown;
  anchors: unknown;
  catalog: unknown;
  assets: Array<Record<string, any>>;
};

const CONTRACT_ENUMS: Record<string, readonly string[]> = {
  head: HEAD_TRAITS,
  ear_L: EARS_TRAITS,
  ear_R: EARS_TRAITS,
  eye_socket_L: EYES_TRAITS,
  eye_socket_R: EYES_TRAITS,
  tail: TAIL_TRAITS,
  body_torso: BODY_TRAITS,
  arm_L: BODY_TRAITS,
  arm_R: BODY_TRAITS,
  leg_L: BODY_TRAITS,
  leg_R: BODY_TRAITS,
};

const sortedKeys = (o: object) => Object.keys(o).sort();

describe('AC-1 檔案清冊', () => {
  it('期望清冊為 85 個且不重複', () => {
    expect(EXPECTED.length).toBe(85);
    expect(EXPECTED_BY_ID.size).toBe(85);
  });

  it('目錄只有 85 張 PNG 與 manifest.json，無子目錄、隱藏檔', () => {
    const entries = readdirSync(DIR, { withFileTypes: true });
    expect(entries.every((e) => e.isFile())).toBe(true);
    const names = entries.map((e) => e.name).sort();
    expect(names).toEqual([...EXPECTED.map((e) => `${e.id}.png`), 'manifest.json'].sort());
    expect(names.some((n) => n.startsWith('.'))).toBe(false);
  });
});

describe('AC-3 manifest 頂層與格式', () => {
  it('頂層 key 集合與值', () => {
    expect(sortedKeys(manifest)).toEqual(
      ['anchors', 'assets', 'canvas', 'catalog', 'pipelineVersion', 'schemaVersion', 'task'],
    );
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.task).toBe('SHINUAN-ART-INTAKE-02');
    expect(manifest.pipelineVersion).toBe('shinuan-art-intake/v1');
    expect(manifest.canvas).toEqual({
      width: 1024,
      height: 1024,
      format: 'PNG RGBA 8-bit (colorType 6), sRGB, non-premultiplied',
    });
    expect(manifest.anchors).toEqual(SECTION1_ANCHORS);
    expect(manifest.catalog).toEqual({ sources: 73, outputs: 85 });
  });

  it('assets 依 id 字典序且 id 集合等於期望清冊', () => {
    const ids = manifest.assets.map((a) => a.id as string);
    expect(ids).toEqual([...ids].sort());
    expect(ids).toEqual(EXPECTED.map((e) => e.id).sort());
  });

  it('格式：2 空白縮排、LF、結尾換行、無本機絕對路徑', () => {
    expect(manifestText).toBe(`${JSON.stringify(manifest, null, 2)}\n`);
    expect(manifestText.includes('\r')).toBe(false);
    expect(manifestText.includes('D:\\')).toBe(false);
    expect(manifestText.includes('C:\\')).toBe(false);
    expect(/\\/.test(manifestText)).toBe(false);
  });

  it('來源張數為 73（不同 source.path 數）', () => {
    expect(new Set(manifest.assets.map((a) => a.source.path)).size).toBe(73);
  });
});

describe('逐筆逐欄', () => {
  const pairSourceHash = new Map<string, string>();

  for (const a of manifest.assets) {
    describe(a.id as string, () => {
      const exp = EXPECTED_BY_ID.get(a.id as string);

      it('在期望清冊內，key 集合精確', () => {
        expect(exp).toBeDefined();
        expect(sortedKeys(a)).toEqual(
          [
            'bitDepth', 'bytes', 'colorType', 'contentBBox', 'file', 'height', 'id', 'layer',
            'part', 'placement', 'sha256', 'source', 'targetAnchor', 'variant', 'width',
          ],
        );
      });

      it('檔案、雜湊、IHDR、bbox、命名', () => {
        const e = exp!;
        expect(a.file).toBe(`${a.id}.png`);
        expect(a.id).toBe((a.file as string).replace(/\.png$/, ''));
        const path = join(DIR, a.file as string);
        expect(existsSync(path)).toBe(true);
        const buf = readFileSync(path);
        expect(a.sha256).toBe(sha256(buf));
        expect(a.bytes).toBe(statSync(path).size);
        expect(a.bytes).toBe(buf.length);
        const header = readPngHeader(buf)!;
        expect(header).not.toBeNull();
        expect(a.width).toBe(header.width);
        expect(a.height).toBe(header.height);
        expect(a.bitDepth).toBe(header.bitDepth);
        expect(a.colorType).toBe(header.colorType);
        // AC-5
        expect([header.width, header.height, header.bitDepth, header.colorType]).toEqual([1024, 1024, 8, 6]);

        const segs = (a.id as string).split('__');
        expect(segs.length).toBe(3);
        expect([a.part, a.variant, a.layer]).toEqual(segs);
        expect([a.part, a.variant, a.layer]).toEqual([e.part, e.variant, e.layer]);
        expect(OUTPUT_NAME_PATTERN.test(a.id as string)).toBe(true);
        expect(existsSync(join(EXOTIC_DIR, a.file as string))).toBe(false);

        const img = decodeImage(buf)!;
        expect(contentBBox(img)).toEqual(a.contentBBox);
        const corners = [0, 1023 * 4, 1023 * 1024 * 4, (1023 * 1024 + 1023) * 4];
        for (const off of corners) expect(img.data[off + 3]).toBe(0);

        // 成對件左右半（AC-6）
        const bb = a.contentBBox as { x: number; width: number };
        expect(bb.width).toBeGreaterThan(0);
        if (e.split === 'pair') {
          if (e.index === 0) expect(bb.x + bb.width).toBeLessThanOrEqual(512);
          else expect(bb.x).toBeGreaterThanOrEqual(512);
          let minX = 1024;
          let maxX = -1;
          for (let y = 0; y < 1024; y++) {
            for (let x = 0; x < 1024; x++) {
              if ((img.data[(y * 1024 + x) * 4 + 3] ?? 0) > 0) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
              }
            }
          }
          if (e.index === 0) expect(maxX).toBeLessThan(512);
          else expect(minX).toBeGreaterThanOrEqual(512);
        }
      });

      it('targetAnchor 與 placement', () => {
        const base = targetAnchorFor(a.id as string);
        if (D12_IN_PLACE_IDS.includes(a.id as string)) {
          // PO D12：未平移，placement 改記 in_place，其餘欄位等於 targetAnchorFor
          expect(base.placement).toBe('aligned');
          expect(a.targetAnchor).toEqual({ ...base, placement: 'in_place' });
        } else {
          expect(a.targetAnchor).toEqual(base);
        }
        expect(a.placement).toEqual({ rule: 'none', reference: null, offset: { dx: 0, dy: 0 } });
      });

      it('契約列舉', () => {
        const list = CONTRACT_ENUMS[a.part as string];
        if (list) expect(list).toContain(a.variant);
        else expect(['eyelid_expr', 'mouth_expr']).toContain(a.part);
      });

      it('source 欄位與 D5 路徑', () => {
        const e = exp!;
        const s = a.source as Record<string, any>;
        expect(sortedKeys(s)).toEqual(e.split === 'pair' ? ['index', 'path', 'sha256', 'split'] : ['path', 'sha256', 'split']);
        expect(['pair', 'none']).toContain(s.split);
        expect(s.split).toBe(e.split);
        expect(/^[0-9a-f]{64}$/.test(s.sha256)).toBe(true);
        if (e.split === 'pair') {
          expect(s.index).toBe(e.index);
          const prev = pairSourceHash.get(e.sourceName);
          if (prev === undefined) pairSourceHash.set(e.sourceName, s.sha256);
          else expect(s.sha256).toBe(prev);
        } else {
          expect('index' in s).toBe(false);
          const hashes = repaired[e.id];
          if (hashes) expect([s.sha256, a.sha256]).toEqual(hashes);
          else expect(s.sha256).toBe(a.sha256);
        }
        expect(s.path).toBe(`art-assets/batches/${e.batch}/cutouts/${e.sourceName}`);
        // D5
        expect(s.path.startsWith('/')).toBe(false);
        expect(s.path.split('/').includes('..')).toBe(false);
        expect(s.path.includes('\\')).toBe(false);
        expect(s.path.startsWith('art-assets/batches/')).toBe(true);
        expect(s.path.endsWith(`/cutouts/${e.sourceName}`)).toBe(true);
      });
    });
  }

  it('成對件 L/R 的 source.sha256 相同且 12 對皆成立', () => {
    const pairs = EXPECTED.filter((e) => e.split === 'pair' && e.index === 0);
    expect(pairs.length).toBe(12);
    for (const l of pairs) {
      const r = EXPECTED.find((e) => e.sourceName === l.sourceName && e.index === 1)!;
      const la = manifest.assets.find((a) => a.id === l.id)!;
      const ra = manifest.assets.find((a) => a.id === r.id)!;
      expect(la.source.sha256).toBe(ra.source.sha256);
    }
  });
});
