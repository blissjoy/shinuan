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

// ---- 獨立的標準 GIF89a 解碼器（解碼端：加入條目後表長到達 1<<size 才升寬） ----
interface DecodedGif { width: number; height: number; frames: Uint8Array[]; maxCodeSize: number; clears: number }
function decodeGif(buf: Buffer): DecodedGif {
  let p = 6;
  const width = buf.readUInt16LE(p), height = buf.readUInt16LE(p + 2);
  const flags = buf[p + 4] as number;
  p += 7;
  p += 3 * (1 << ((flags & 7) + 1));
  const frames: Uint8Array[] = [];
  let maxCodeSize = 0, clears = 0;
  for (;;) {
    const t = buf[p++] as number;
    if (t === 0x3b) break;
    if (t === 0x21) { p++; for (let n = buf[p++] as number; n !== 0; n = buf[p++] as number) p += n; continue; }
    if (t !== 0x2c) throw new Error(`非法區塊 0x${t.toString(16)} @${p - 1}`);
    p += 9; // 左、上、寬、高、flags（本編碼器無區域色盤）
    const minCode = buf[p++] as number;
    const bytes: number[] = [];
    for (let n = buf[p++] as number; n !== 0; n = buf[p++] as number) { for (let i = 0; i < n; i++) bytes.push(buf[p + i] as number); p += n; }
    const clear = 1 << minCode, eoi = clear + 1;
    const out: number[] = [];
    let table: number[][] = [];
    const reset = () => { table = []; for (let i = 0; i < clear; i++) table.push([i]); table.push([]); table.push([]); };
    reset();
    let size = minCode + 1, bitPos = 0, prev: number[] | null = null;
    for (;;) {
      if (bitPos + size > bytes.length * 8) throw new Error('LZW 串流在 EOI 前結束');
      let code = 0;
      for (let b = 0; b < size; b++) code |= (((bytes[(bitPos + b) >> 3] as number) >>((bitPos + b) & 7)) & 1) << b;
      bitPos += size;
      maxCodeSize = Math.max(maxCodeSize, size);
      if (code === clear) { reset(); size = minCode + 1; prev = null; clears++; continue; }
      if (code === eoi) break;
      let entry: number[];
      if (code < table.length) entry = table[code] as number[];
      else if (code === table.length && prev) entry = [...prev, prev[0] as number];
      else throw new Error(`非法碼字 ${code}（表長 ${table.length}，碼寬 ${size}）`);
      for (const v of entry) out.push(v);
      if (prev && table.length < 4096) {
        table.push([...prev, entry[0] as number]);
        if (table.length === 1 << size && size < 12) size++;
      }
      prev = entry;
    }
    frames.push(Uint8Array.from(out));
  }
  return { width, height, frames, maxCodeSize, clears };
}

const sideManifest = JSON.parse(readFileSync(new URL('../../assets/cats/side_walk/manifest.json', import.meta.url), 'utf8'));

describe('入庫資產（AC-1；階段 1 ＋ 階段 2 ＋ 階段 3 累計）', () => {
  it('76 檔（A 組 8 ＋ side_walk 清冊全部 68，含階段 2 新增 11 張花色 mask、階段 3 新增 32 張變體與 D11 pose_turn_15、#371 無耳圓頭 2 張）皆 1024x1024、RGBA8（colorType=6）且 SHA-256 與兩份 manifest 一致', () => {
    const v = preview.verifyStage1Assets();
    expect(v.total).toBe(76);
    expect(v.rows.map((r: { file: string }) => r.file)).toEqual(expect.arrayContaining(['body_torso__pose_turn_15__fur_base.png', 'body_torso__pose_turn_15__linework.png']));
    expect(v.sideManifestFilesCount).toBe(68);
    expect(v.rows.filter((r: { ok: boolean }) => !r.ok).map((r: { file: string }) => r.file)).toEqual([]);
    expect(v.passed).toBe(76);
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
  it('boxDownscale：整數倍正確平均；非整數倍（1024→192）即使輸出寬高為整數也須拒絕', () => {
    const img = { width: 1024, height: 1024, data: new Uint8Array(1024 * 1024 * 4).fill(200) };
    const out = preview.boxDownscale(img, 4);
    expect([out.width, out.height]).toEqual([256, 256]);
    expect(Buffer.from(out.data).equals(Buffer.alloc(256 * 256 * 4, 200))).toBe(true);
    expect(() => preview.boxDownscale(img, 1024 / 192)).toThrow('無法整除');
    expect(() => preview.runPreview({ out: mkdtempSync(join(tmp, 'bad-')), size: 192 })).toThrow('無法整除');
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
    expect(m.assets.passed).toBe(76);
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

describe('GIF89a＋LZW 完整解碼驗證（Codex R1 Blocking #1）', () => {
  const mkCanvas = (w: number, h: number, fill: (x: number, y: number) => [number, number, number]) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...fill(x, y), 255], (y * w + x) * 4);
    return { width: w, height: h, data };
  };
  const expectIdx = (c: { width: number; height: number; data: Uint8Array }) => {
    const e = new Uint8Array(c.width * c.height);
    for (let i = 0; i < e.length; i++) e[i] = preview.quantize(c.data[i * 4], c.data[i * 4 + 1], c.data[i * 4 + 2]);
    return e;
  };
  it('偽隨機高熵影格：跨越 9→10→…→12 bit 升寬與 4096 碼字 clear 後，逐像素解碼一致', () => {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 8; };
    const noisy = mkCanvas(160, 120, () => [rnd() % 256, rnd() % 256, rnd() % 256]);
    // encodeGif 以第一幀尺寸為全域畫布，故各幀尺寸一致
    const flat = mkCanvas(160, 120, () => [10, 200, 30]);
    const gradient = mkCanvas(160, 120, (x, y) => [(x * 7) % 256, (y * 11) % 256, ((x + y) * 3) % 256]);
    const frames = [noisy, flat, gradient];
    const d = decodeGif(preview.encodeGif(frames.map((canvas) => ({ canvas, delayCs: 5 }))));
    expect(d.frames).toHaveLength(3);
    expect(d.maxCodeSize).toBe(12);
    expect(d.clears).toBeGreaterThan(3); // 每幀起始 clear ＋ 至少一次碼表滿的 clear
    frames.forEach((c, i) => {
      expect((d.frames[i] as Uint8Array).length).toBe(c.width * c.height);
      expect(Buffer.from(d.frames[i] as Uint8Array).equals(Buffer.from(expectIdx(c)))).toBe(true);
    });
  });
  it('剛好跨過 9-bit 上限（碼字 511→512）附近的各長度影格皆可正確解碼', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 8; };
    for (let n = 480; n <= 560; n++) {
      const c = mkCanvas(n, 1, () => [rnd() % 256, rnd() % 256, rnd() % 256]);
      const d = decodeGif(preview.encodeGif([{ canvas: c, delayCs: 2 }]));
      expect(Buffer.from(d.frames[0] as Uint8Array).equals(Buffer.from(expectIdx(c))), `n=${n}`).toBe(true);
    }
  });
  it('runPreview 輸出之 0.35x GIF：22 幀逐幀完整解碼，像素數＝寬×高，索引皆合法', () => {
    const dir = mkdtempSync(join(tmp, 'gif-'));
    preview.runPreview({ out: dir, size: 256 });
    const buf = readFileSync(join(dir, 'slowmo-0.35x.gif'));
    expect(buf.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    const d = decodeGif(buf);
    expect(d.frames).toHaveLength(22);
    for (const f of d.frames) {
      expect(f.length).toBe(d.width * d.height);
      expect(Math.max(...f)).toBeLessThan(256);
    }
  }, 180000);
});
