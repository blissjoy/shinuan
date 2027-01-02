import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RIV_SLOT_ASSET_IDS, RIV_SLOT_NAMES, slotUniqueName } from '@shinuan/cat-compositor';
import { CAT_MAIN_VM_PROPERTIES } from '@shinuan/cat-rive-bridge';
import { RivIntegrityError, parseRivManifest, sha256Hex, verifyRivAgainstManifest } from '../src/index';

// #120 R-3／ADR-004 P-10：manifest 結構、SHA-256 與實體 .riv 的 fail-closed 核對。

const RIVE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'assets', 'rive');
const MANIFEST_PATH = join(RIVE_DIR, 'shinuan_cat_core.manifest.json');

function goodManifest(sha = 'ab'.repeat(32), size = 10): Record<string, unknown> {
  return {
    schemaVersion: 1,
    file: 'shinuan_cat_core.riv',
    versionedFile: `shinuan_cat_core.${sha.slice(0, 12)}.riv`,
    version: sha.slice(0, 12),
    sha256: sha,
    size,
    riveCliVersion: '1.12.0',
    watermarked: true,
    signed: false,
    viewModel: 'CatMainVM',
    slots: RIV_SLOT_NAMES.map((name) => ({ name, assetId: RIV_SLOT_ASSET_IDS[name], uniqueName: slotUniqueName(name) })),
    vmProperties: CAT_MAIN_VM_PROPERTIES.map((p) => ({ name: p.name, type: p.type })),
  };
}

function clone(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(goodManifest())) as Record<string, unknown>;
}

describe('parseRivManifest', () => {
  it('合法 manifest 通過並原樣回傳', () => {
    const m = goodManifest();
    const r = parseRivManifest(m);
    expect(r.sha256).toBe('ab'.repeat(32));
    expect(r.slots).toHaveLength(56);
    expect(r.vmProperties).toHaveLength(14);
  });

  it.each([
    ['null', null],
    ['字串', 'x'],
    ['數字', 1],
  ])('非物件（%s）一律拒絕', (_l, v) => {
    expect(() => parseRivManifest(v)).toThrow(RivIntegrityError);
  });

  const mutations: Array<[string, (m: Record<string, unknown>) => void, RegExp]> = [
    ['schemaVersion 非 1', (m) => void (m['schemaVersion'] = 2), /schemaVersion/],
    ['sha256 長度不足', (m) => void (m['sha256'] = 'abc'), /sha256/],
    ['sha256 含大寫', (m) => void (m['sha256'] = 'AB'.repeat(32)), /sha256/],
    ['size 為 0', (m) => void (m['size'] = 0), /size/],
    ['size 為小數', (m) => void (m['size'] = 1.5), /size/],
    ['versionedFile 格式不符', (m) => void (m['versionedFile'] = 'shinuan_cat_core.riv'), /versionedFile/],
    ['version 與 sha256 前 12 碼不符', (m) => void (m['version'] = '000000000000'), /version/],
    ['versionedFile 與 version 不一致', (m) => void (m['versionedFile'] = 'shinuan_cat_core.000000000000.riv'), /versionedFile/],
    ['file 非 shinuan_cat_core.riv', (m) => void (m['file'] = 'other.riv'), /file/],
    ['viewModel 名稱錯誤', (m) => void (m['viewModel'] = 'OtherVM'), /viewModel/],
    ['slots 少一筆', (m) => void (m['slots'] = (m['slots'] as unknown[]).slice(1)), /slots/],
    ['slots 只少最後一筆（55 筆，其餘正確）', (m) => void (m['slots'] = (m['slots'] as unknown[]).slice(0, -1)), /slots 必須為 56 筆/],
    [
      'slots 多一筆（57 筆，前 56 筆正確）',
      (m) => void (m['slots'] as unknown[]).push({ name: 'extra', assetId: 54, uniqueName: 'extra-54' }),
      /slots 必須為 56 筆/,
    ],
    [
      'slots[0] assetId 漂移',
      (m) => void ((m['slots'] as Array<Record<string, unknown>>)[0]!['assetId'] = 2),
      /slots\[0\]/,
    ],
    [
      'slots[16] uniqueName 不符',
      (m) => void ((m['slots'] as Array<Record<string, unknown>>)[16]!['uniqueName'] = 'slot_tail-16'),
      /slots\[16\]/,
    ],
    ['舊版 44 筆（沒有嘴線與閉眼線）', (m) => void (m['slots'] = (m['slots'] as unknown[]).slice(0, 44)), /slots 必須為 56 筆/],
    [
      'slots[44] 嘴線錯名',
      (m) => void ((m['slots'] as Array<Record<string, unknown>>)[44]!['name'] = 'mouth_expr__smile'),
      /slots\[44\]/,
    ],
    [
      'slots[51]、slots[52] 閉眼線對調',
      (m) => void (m['slots'] as unknown[]).splice(51, 2, ...(m['slots'] as unknown[]).slice(51, 53).reverse()),
      /slots\[51\]/,
    ],
    ['vmProperties 少一筆', (m) => void (m['vmProperties'] = (m['vmProperties'] as unknown[]).slice(1)), /vmProperties/],
    [
      'vmProperties[6] 型別不符',
      (m) => void ((m['vmProperties'] as Array<Record<string, unknown>>)[6]!['type'] = 'Number'),
      /vmProperties\[6\]/,
    ],
    [
      'vmProperties[0] 名稱不符',
      (m) => void ((m['vmProperties'] as Array<Record<string, unknown>>)[0]!['name'] = 'coreAnim'),
      /vmProperties\[0\]/,
    ],
  ];
  for (const [label, mutate, re] of mutations) {
    it(`fail-closed：${label}`, () => {
      const m = clone();
      mutate(m);
      expect(() => parseRivManifest(m)).toThrow(RivIntegrityError);
      expect(() => parseRivManifest(m)).toThrow(re);
    });
  }
});

describe('sha256Hex', () => {
  it('與 node:crypto 結果一致（含空輸入）', async () => {
    const data = new TextEncoder().encode('shinuan-rive-manifest');
    expect(await sha256Hex(data)).toBe(createHash('sha256').update(data).digest('hex'));
    expect(await sha256Hex(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('只雜湊 subarray 的有效範圍（不含底層 buffer 其他位元組）', async () => {
    const whole = new Uint8Array([9, 9, 1, 2, 3, 9]);
    const view = whole.subarray(2, 5);
    expect(await sha256Hex(view)).toBe(createHash('sha256').update(Buffer.from([1, 2, 3])).digest('hex'));
  });

  it('沒有 crypto.subtle 時 fail-closed 拋 RivIntegrityError', async () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      await expect(sha256Hex(new Uint8Array([1]))).rejects.toBeInstanceOf(RivIntegrityError);
    } finally {
      if (desc) Object.defineProperty(globalThis, 'crypto', desc);
      else delete (globalThis as Record<string, unknown>)['crypto'];
    }
  });
});

describe('verifyRivAgainstManifest', () => {
  const bytes = new TextEncoder().encode('fake-riv-bytes');
  const sha = createHash('sha256').update(bytes).digest('hex');

  it('size 與 SHA-256 皆相符通過', async () => {
    const m = parseRivManifest(goodManifest(sha, bytes.byteLength));
    await expect(verifyRivAgainstManifest(m, bytes)).resolves.toBeUndefined();
  });

  it('size 不符 fail-closed', async () => {
    const m = parseRivManifest(goodManifest(sha, bytes.byteLength + 1));
    await expect(verifyRivAgainstManifest(m, bytes)).rejects.toThrow(/size 不符/);
  });

  it('位元組被竄改 1 byte（size 相同、SHA 不同）fail-closed', async () => {
    const m = parseRivManifest(goodManifest(sha, bytes.byteLength));
    const tampered = bytes.slice();
    tampered[0] = tampered[0]! ^ 0xff;
    await expect(verifyRivAgainstManifest(m, tampered)).rejects.toBeInstanceOf(RivIntegrityError);
    await expect(verifyRivAgainstManifest(m, tampered)).rejects.toThrow(/SHA-256 不符/);
  });
});

describe('實體 manifest 與 .riv（assets/rive）', () => {
  it('shinuan_cat_core.manifest.json 存在、通過 parse，且 versionedFile 與 file 兩個實體 .riv 的 SHA-256／size 皆相符', async () => {
    expect(existsSync(MANIFEST_PATH), 'manifest 必須存在（fail-closed）').toBe(true);
    const manifest = parseRivManifest(JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as unknown);
    expect(manifest.signed).toBe(false);
    for (const f of [manifest.file, manifest.versionedFile]) {
      const p = join(RIVE_DIR, f);
      expect(existsSync(p), `${f} 必須存在`).toBe(true);
      await verifyRivAgainstManifest(manifest, new Uint8Array(readFileSync(p)));
    }
  });

  it('把實體 .riv 改 1 byte 後必須被 manifest 拒絕', async () => {
    const manifest = parseRivManifest(JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as unknown);
    const bytes = new Uint8Array(readFileSync(join(RIVE_DIR, manifest.versionedFile)));
    bytes[bytes.length >> 1] = bytes[bytes.length >> 1]! ^ 0x01;
    await expect(verifyRivAgainstManifest(manifest, bytes)).rejects.toThrow(/SHA-256 不符/);
  });
});
