// SHINUAN-ART-SIDEWALK-01（#313）：階段 1 入庫資產與側面合成預覽腳本（依 manifest layout 對位）單元測試。
// 僅驗證 Repo 內已入庫資產與預覽腳本行為；證據輸出寫入暫存目錄，不入庫。

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import * as previewModule from '../../scripts/art-preview/side-walk-stage1.mjs';

// .mjs 腳本由 allowJs 推斷型別過窄，測試以寬鬆型別呼叫其匯出。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const preview: any = previewModule;

const tmp = mkdtempSync(join(tmpdir(), 'side-walk-stage1-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const sideManifest = JSON.parse(readFileSync(new URL('../../assets/cats/side_walk/manifest.json', import.meta.url), 'utf8'));

describe('階段 1 入庫資產（AC-1）', () => {
  it('31 檔（A 組 8 ＋ B 組 23，含 D11 pose_turn_15）皆 1024x1024、RGBA8（colorType=6）且 SHA-256 與兩份 manifest 一致', () => {
    const v = preview.verifyStage1Assets();
    expect(v.total).toBe(31);
    expect(v.rows.map((r: { file: string }) => r.file)).toEqual(expect.arrayContaining(['body_torso__pose_turn_15__fur_base.png', 'body_torso__pose_turn_15__linework.png']));
    expect(v.sideManifestFilesCount).toBe(23);
    expect(v.rows.filter((r: { ok: boolean }) => !r.ok).map((r: { file: string }) => r.file)).toEqual([]);
    expect(v.passed).toBe(31);
  });
});

describe('side_walk manifest layout（D10）', () => {
  const layout = sideManifest.layout;
  it('每個 layout 零件所引用的 PNG 都存在於 manifest files', () => {
    const files = new Set(sideManifest.files.map((f: { file: string }) => f.file));
    const refs: string[] = [];
    for (const p of [...layout.parts, ...Object.values(layout.optionalParts)] as Array<{ slot: string; layers: string[] }>) {
      for (const l of p.layers) refs.push(`${p.slot}__normal__${l}.png`);
    }
    for (const a of Object.values(layout.alternateExpressions) as Array<{ slot: string }>) refs.push(`${a.slot}__normal__linework.png`);
    for (const r of refs) expect(files.has(r), r).toBe(true);
  });
  it('zOrder 嚴格遞增且 side_chest_ruff 為 optionalParts（限長毛）', () => {
    const z = layout.parts.map((p: { zOrder: number }) => p.zOrder);
    expect([...z].sort((a, b) => a - b)).toEqual(z);
    expect(new Set(z).size).toBe(z.length);
    expect(layout.parts.some((p: { id: string }) => p.id === 'side_chest_ruff')).toBe(false);
    expect(layout.optionalParts.side_chest_ruff.visibleWhen).toContain('long');
  });
  it('腳底基準線為 926，且每個零件含合法 pivot／scale', () => {
    expect(layout.canvas.footBaselineY).toBe(926);
    for (const p of layout.parts) {
      expect(p.scale).toBeGreaterThan(0);
      expect(Number.isFinite(p.pivot.x) && Number.isFinite(p.pivot.y)).toBe(true);
    }
  });
});

describe('仿射與合成', () => {
  it('layoutMatrix：來源中心 (512,512) 落在 (x,y)，且不受 rotDeg 影響', () => {
    for (const rot of [0, 8, -6]) {
      const m = preview.layoutMatrix({ x: 300, y: 400, scale: 0.5, rotDeg: rot });
      expect(m[0] * 512 + m[2] * 512 + m[4]).toBeCloseTo(300, 6);
      expect(m[1] * 512 + m[3] * 512 + m[5]).toBeCloseTo(400, 6);
    }
  });
  it('matInvert 與 matMul 互為反運算；rotAbout 保持 pivot 不動', () => {
    const m = preview.matMul(preview.rotAbout(20, 100, 50), [0.7, 0, 0, 0.7, 13, -4]);
    const id = preview.matMul(m, preview.matInvert(m));
    [1, 0, 0, 1, 0, 0].forEach((v, i) => expect(id[i]).toBeCloseTo(v, 9));
    const r = preview.rotAbout(30, 100, 50);
    expect(r[0] * 100 + r[2] * 50 + r[4]).toBeCloseTo(100, 9);
    expect(r[1] * 100 + r[3] * 50 + r[5]).toBeCloseTo(50, 9);
  });
  it('compositeAffine：不透明紅塊平移 over 到透明畫布', () => {
    const src = { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4) };
    for (let i = 0; i < 16; i++) src.data.set([255, 0, 0, 255], i * 4);
    const dst = { width: 10, height: 10, data: new Uint8Array(10 * 10 * 4) };
    preview.compositeAffine(dst, src, [1, 0, 0, 1, 3, 3]);
    const px = (x: number, y: number) => Array.from(dst.data.slice((y * 10 + x) * 4, (y * 10 + x) * 4 + 4));
    expect(px(4, 4)).toEqual([255, 0, 0, 255]);
    expect(px(1, 1)[3]).toBe(0);
  });
  it('slowmoDelayCs：0.35× 慢放延遲約為 1× 的 2.86 倍', () => {
    expect(preview.slowmoDelayCs(4)).toBe(95);
    expect(preview.slowmoDelayCs(2)).toBe(48);
  });
  it('walkPose：腿手反相、循環首尾連續', () => {
    const a = preview.walkPose(2, 8);
    expect(a.legNear).toBeCloseTo(-a.legFar, 9);
    expect(a.armNear).toBeCloseTo(-a.armFar, 9);
    expect(preview.walkPose(0, 8).legNear).toBeCloseTo(preview.walkPose(8, 8).legNear, 9);
  });
});

describe('合成預覽腳本端到端（AC-2／AC-3）', () => {
  it('runPreview 產出裝配圖／contact sheet／GIF／metrics，側面站立不溢出畫布且遠側較暗', () => {
    const m = preview.runPreview({ out: tmp, size: 256 });
    for (const f of ['side-stand-assembly.png', 'side-stand-assembly-long.png', 'turn-5-frames.png', 'slowmo-contact-sheet.png', 'slowmo-0.35x.gif', 'metrics.json']) {
      expect(existsSync(join(tmp, f)), f).toBe(true);
    }
    expect(readFileSync(join(tmp, 'slowmo-0.35x.gif')).subarray(0, 6).toString('ascii')).toBe('GIF89a');
    expect(m.assets.passed).toBe(31);
    expect(m.canvasOverflowOrTouchingEdge.pose_turn_15).toBe(false);
    expect(m.canvasOverflowOrTouchingEdge.side_stand).toBe(false);
    expect(m.canvasOverflowOrTouchingEdge.side_stand_long_coat).toBe(false);
    for (const t of Object.values(m.farTone) as Array<{ darker: boolean; alphaDifferingPixels: number }>) {
      expect(t.darker).toBe(true);
      expect(t.alphaDifferingPixels).toBe(0);
    }
    expect(m.sequence).toHaveLength(22);
    expect(m.sequence.slice(0, 6).map((s: { label: string }) => s.label)).toEqual(['front', 'turn_15', 'turn_34', 'turn_profile', 'side_crouch', 'side_stand']);
    // 側面站立腳底與 layout 基準線（926）差距不超過輸出高度 3%
    expect(Math.abs(m.footBaseline.sideStandDeltaFromLayoutFoot)).toBeLessThan(256 * 0.03);
  }, 180000);
});
