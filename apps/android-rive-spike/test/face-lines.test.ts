/**
 * PR #400 R1：Android Rive 驗證 App 必須預備、注入 9 張必備嘴線與閉眼線（契約 §3.1.3），缺一張即拒絕載入。
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FACE_LINE_SLOT_NAMES as PKG_FACE_LINES, ALL_STAGE_SLOT_NAMES, slotUniqueName as pkgSlotUniqueName } from '@shinuan/cat-compositor';
import { FACE_LINE_SLOT_NAMES, INJECT_SLOT_NAMES, missingFaceLines, slotRelPath, slotUniqueName } from '../src/contract';

const repo = (rel: string) => fileURLToPath(new URL(`../../../${rel}`, import.meta.url));
const source = (rel: string) => readFileSync(repo(`apps/android-rive-spike/${rel}`), 'utf8');

describe('android-rive-spike 必備臉部線稿', () => {
  it('注入清單為 24 槽加 9 張線稿，uniqueName 與套件一致', () => {
    expect(FACE_LINE_SLOT_NAMES).toEqual([...PKG_FACE_LINES]);
    expect(INJECT_SLOT_NAMES).toEqual([...ALL_STAGE_SLOT_NAMES, ...PKG_FACE_LINES]);
    expect(INJECT_SLOT_NAMES).toHaveLength(33);
    for (const s of INJECT_SLOT_NAMES) expect(slotUniqueName(s)).toBe(pkgSlotUniqueName(s));
  });

  it('線稿四組外觀共用同一路徑，其餘槽位依外觀分目錄', () => {
    for (const s of FACE_LINE_SLOT_NAMES) expect(slotRelPath(s, 'pure_white')).toBe(`face-lines/${s}.png`);
    expect(slotRelPath('slot_head', 'pure_white')).toBe('slots/pure_white/slot_head.png');
  });

  it('9 張原圖都存在且為 1024', () => {
    for (const s of FACE_LINE_SLOT_NAMES) {
      const file = ['exotic_flat_face', 'shared_variants'].map((d) => repo(`assets/cats/${d}/${s}.png`)).find((f) => existsSync(f));
      expect(file, s).toBeDefined();
      const png = readFileSync(file!);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], s).toEqual([1024, 1024]);
    }
  });

  it.each([...PKG_FACE_LINES])('缺 %s 即判定不可載入', (name) => {
    const rows = INJECT_SLOT_NAMES.map((slot) => ({ slot, key: slot === name ? null : slot }));
    expect(missingFaceLines(rows)).toEqual([name]);
    expect(missingFaceLines(rows.filter((r) => r.slot !== name))).toEqual([name]);
  });

  it('齊全時放行；App 端在載入 .riv 前套用此判定', () => {
    expect(missingFaceLines(INJECT_SLOT_NAMES.map((slot) => ({ slot, key: slot })))).toEqual([]);
    const app = source('src/SpikeC.tsx');
    expect(app).toContain('for (const slot of INJECT_SLOT_NAMES)');
    expect(app.indexOf('missingFaceLines(slots)')).toBeGreaterThan(-1);
    expect(app.indexOf('missingFaceLines(slots)')).toBeLessThan(app.indexOf('RiveFileFactory.fromFileURL(fileUri'));
  });
});
