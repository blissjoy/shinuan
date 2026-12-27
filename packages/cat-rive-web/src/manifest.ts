/**
 * `.riv` manifest 與 SHA-256 fail-closed 核對（#120 R-3、ADR-004 P-10）。
 *
 * - Web 端載入流程：讀 `shinuan_cat_core.manifest.json` → 取 `versionedFile`（檔名含內容雜湊前 12 碼，防快取）
 *   → 下載位元組 → 以 {@link verifyRivAgainstManifest} 核對 SHA-256 與 size；任何不符一律拋錯，不得載入。
 * - 只使用 `globalThis.crypto.subtle`（瀏覽器與 Node 20+ 皆有），不引入平台專屬依賴。
 */

import { ALL_STAGE_SLOT_NAMES, SIDE_SLOT_ASSET_IDS, SIDE_SLOT_NAMES, STAGE_SLOT_ASSET_IDS, slotUniqueName } from '@shinuan/cat-compositor';
import { CAT_MAIN_VM_PROPERTIES, RIVE_VIEW_MODEL_NAME } from '@shinuan/cat-rive-bridge';

export interface RivManifestSlot {
  readonly name: string;
  readonly assetId: number;
  readonly uniqueName: string;
}

export interface RivManifestVmProperty {
  readonly name: string;
  readonly type: string;
}

export interface RivManifest {
  readonly schemaVersion: number;
  readonly file: string;
  readonly versionedFile: string;
  readonly version: string;
  readonly sha256: string;
  readonly size: number;
  readonly riveCliVersion: string;
  readonly watermarked: boolean;
  readonly signed: boolean;
  readonly viewModel: string;
  readonly slots: readonly RivManifestSlot[];
  readonly vmProperties: readonly RivManifestVmProperty[];
}

export class RivIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RivIntegrityError';
  }
}

/** `.riv` 要求的全部槽位：17 基本＋7 姿勢＋20 側面。 */
const SLOT_NAMES = [...ALL_STAGE_SLOT_NAMES, ...SIDE_SLOT_NAMES] as const;
const SLOT_ASSET_IDS = { ...STAGE_SLOT_ASSET_IDS, ...SIDE_SLOT_ASSET_IDS };

const VERSIONED_RE = /^shinuan_cat_core\.[0-9a-f]{12}\.riv$/;

/** 解析並驗證 manifest 結構（含 44 槽〔17 基本＋7 姿勢＋20 側面〕與 14 VM 屬性與單一真相來源常數逐一相符）；不符拋 {@link RivIntegrityError}。 */
export function parseRivManifest(json: unknown): RivManifest {
  if (typeof json !== 'object' || json === null) throw new RivIntegrityError('manifest 不是物件');
  const m = json as Record<string, unknown>;
  const fail = (why: string): never => {
    throw new RivIntegrityError(`manifest 不合規：${why}`);
  };
  if (m['schemaVersion'] !== 1) fail('schemaVersion 必須為 1');
  if (typeof m['sha256'] !== 'string' || !/^[0-9a-f]{64}$/.test(m['sha256'])) fail('sha256 必須為 64 碼小寫十六進位');
  if (typeof m['size'] !== 'number' || !Number.isInteger(m['size']) || m['size'] <= 0) fail('size 必須為正整數');
  if (typeof m['versionedFile'] !== 'string' || !VERSIONED_RE.test(m['versionedFile'])) fail('versionedFile 格式不符');
  if (typeof m['version'] !== 'string' || m['version'] !== (m['sha256'] as string).slice(0, 12)) fail('version 必須為 sha256 前 12 碼');
  if (m['versionedFile'] !== `shinuan_cat_core.${m['version'] as string}.riv`) fail('versionedFile 與 version 不一致');
  if (m['file'] !== 'shinuan_cat_core.riv') fail('file 必須為 shinuan_cat_core.riv');
  if (m['viewModel'] !== RIVE_VIEW_MODEL_NAME) fail(`viewModel 必須為 ${RIVE_VIEW_MODEL_NAME}`);

  const slots = m['slots'];
  if (!Array.isArray(slots) || slots.length !== SLOT_NAMES.length) fail(`slots 必須為 ${SLOT_NAMES.length} 筆`);
  (slots as RivManifestSlot[]).forEach((s, i) => {
    const name = SLOT_NAMES[i]!;
    if (s?.name !== name || s.assetId !== SLOT_ASSET_IDS[name] || s.uniqueName !== slotUniqueName(name)) {
      fail(`slots[${i}] 與單一真相來源（${name}／${SLOT_ASSET_IDS[name]}／${slotUniqueName(name)}）不符`);
    }
  });

  const props = m['vmProperties'];
  if (!Array.isArray(props) || props.length !== CAT_MAIN_VM_PROPERTIES.length) fail(`vmProperties 必須為 ${CAT_MAIN_VM_PROPERTIES.length} 筆`);
  (props as RivManifestVmProperty[]).forEach((p, i) => {
    const spec = CAT_MAIN_VM_PROPERTIES[i]!;
    if (p?.name !== spec.name || p.type !== spec.type) fail(`vmProperties[${i}] 與契約（${spec.name}:${spec.type}）不符`);
  });
  return m as unknown as RivManifest;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new RivIntegrityError('此環境沒有 crypto.subtle，無法核對 SHA-256（fail-closed）');
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await subtle.digest('SHA-256', copy);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 以 manifest 核對 `.riv` 位元組之 size 與 SHA-256；不符拋 {@link RivIntegrityError}（fail-closed）。 */
export async function verifyRivAgainstManifest(manifest: RivManifest, bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength !== manifest.size) {
    throw new RivIntegrityError(`.riv size 不符：manifest ${manifest.size}，實際 ${bytes.byteLength}`);
  }
  const actual = await sha256Hex(bytes);
  if (actual !== manifest.sha256) {
    throw new RivIntegrityError(`.riv SHA-256 不符：manifest ${manifest.sha256}，實際 ${actual}`);
  }
}
