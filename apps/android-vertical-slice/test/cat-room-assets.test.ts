/**
 * 貓屋（SCR-ADOPT-02A／02B）Android 端資產一致性（#201 D0）：
 * ① CAT_ROOM_ASSET_PATHS 皆登錄於 assets/scene/manifest.json 且檔案存在；
 * ② cat-room-ui.tsx 的 Metro require 路徑皆落在 CAT_ROOM_ASSET_PATHS，確保換圖不脫鉤。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAT_ROOM_ASSET_PATHS } from '../src/view-model/cat-room';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const manifest = JSON.parse(readFileSync(join(repoRoot, 'assets', 'scene', 'manifest.json'), 'utf8')) as { assets: { path: string }[] };
const manifestPaths = new Set(manifest.assets.map((a) => a.path));
const uiSource = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'cat-room-ui.tsx'), 'utf8');

describe('貓屋資產（Android）', () => {
  it('CAT_ROOM_ASSET_PATHS 皆在 manifest 且檔案存在', () => {
    for (const p of Object.values(CAT_ROOM_ASSET_PATHS)) {
      expect(manifestPaths.has(p), p).toBe(true);
      expect(existsSync(join(repoRoot, p)), p).toBe(true);
    }
  });

  it('cat-room-ui.tsx 的 require 路徑皆在 CAT_ROOM_ASSET_PATHS 內', () => {
    const allowed = new Set<string>(Object.values(CAT_ROOM_ASSET_PATHS));
    const required = [...uiSource.matchAll(/require\('\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/[^']+)'\)/g)].map((m) => m[1]!);
    expect(required.length).toBeGreaterThan(0);
    for (const p of required) expect(allowed.has(p), p).toBe(true);
    // 反向：貓屋登錄的資產皆有被 UI 引用（ico_05 等未列入者不要求）
    for (const p of allowed) expect(required.includes(p), p).toBe(true);
  });
});
