import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { SPIKE_COMPOSITOR_RESOLUTION, SPIKE_VARIANTS } from '@shinuan/cat-compositor/fixtures';
import type { Page } from '@playwright/test';
import pngjs from 'pngjs';

const { PNG } = pngjs;

export const REPO_ROOT = resolve(import.meta.dirname, '..', '..', '..');
/** 證據輸出目錄（預設在已被 .gitignore 忽略的暫存區；可用 SPIKE_EVIDENCE_DIR 覆寫）。 */
export const EVIDENCE_DIR = process.env['SPIKE_EVIDENCE_DIR'] ?? join(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike', 'evidence');
export const CLI_BASELINE_DIR = process.env['SPIKE_CLI_BASELINE_DIR'] ?? join(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike', 'cli-baseline');

export function evidencePath(...parts: string[]): string {
  const p = join(EVIDENCE_DIR, ...parts);
  mkdirSync(dirname(p), { recursive: true });
  return p;
}

export function writeJson(rel: string, data: unknown): string {
  const p = evidencePath(rel);
  writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
  return p;
}

/** 頁面內 `window.__spike` 的型別（只列測試用到的成員）。 */
export interface SpikeApi {
  ready: Promise<any>;
  contentReady: Promise<void>;
  getDiagnostics(): any;
  getMetrics(): any;
  getSlotTimings(): any;
  getLastWrite(): any;
  getAdvanceCount(): number;
  getPageErrors(): string[];
  getStateChangeEvents(): Array<{ tMs: number; data: unknown }>;
  resetStateChangeEvents(): void;
  getState(): Record<string, number | boolean>;
  readInputs(): Record<string, number | boolean | null>;
  apply(partial: Record<string, number | boolean>): any;
  applyViewModel(vm: unknown, local?: unknown): any;
  measureFps(ms: number): Promise<any>;
  capture(bgHex: string): Promise<string>;
  measureInputLatency(runs: number): Promise<any>;
  trackEyeDiff(ms: number, partial?: Record<string, number | boolean>): Promise<{ samples: Array<{ tMs: number; diff: number; delta: number; dark: number }>; maxDiff: number; maxDelta: number; darkMin: number; darkMax: number }>;
  soak(durationMs: number, sampleMs: number, exercise?: boolean): Promise<any>;
  dispose(): void;
  runtimeVersion: string;
}

export function query(q: Record<string, string | number | boolean>): string {
  return '/?' + new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
}

/** 開啟驗證頁並等待載入完成，回傳診斷。載入失敗時拋錯。 */
export async function openSpike(page: Page, q: Record<string, string | number | boolean>): Promise<any> {
  await page.goto(query(q));
  return await page.evaluate(async (waitContent) => {
    const s = (window as unknown as { __spike: SpikeApi }).__spike;
    const diag = await s.ready;
    // preserve=1 時可偵測內容幀：等到 RIVE 標誌動畫結束、貓咪內容出現，再多等 300 ms 讓狀態機穩定
    if (waitContent) {
      await s.contentReady;
      await new Promise((r) => setTimeout(r, 300));
    }
    return diag;
  }, q['preserve'] === 1 || q['preserve'] === true || q['preserve'] === '1');
}

export async function applyInputs(page: Page, partial: Record<string, number | boolean>): Promise<any> {
  return page.evaluate((p) => (window as unknown as { __spike: SpikeApi }).__spike.apply(p), partial);
}

/**
 * 擷取畫布畫素並寫成 PNG（頁面需以 `preserve=1` 開啟）。
 * 不使用 Playwright 的元素／區域截圖：WebGL 畫布在合成器截圖時可能得到全黑影像（實測），
 * 改由頁面內 `canvas` 直接讀取繪圖緩衝區，並鋪上 `bgHex` 底色。
 */
export async function shotCanvas(page: Page, rel: string, bgHex = '#ffffff'): Promise<string> {
  const url = await page.evaluate((bg) => (window as unknown as { __spike: SpikeApi }).__spike.capture(bg), bgHex);
  const path = evidencePath(rel);
  writeFileSync(path, Buffer.from(url.split(',')[1]!, 'base64'));
  return path;
}

/** 等待 `ms` 毫秒（頁面內計時，避免 Node 端排程抖動）。 */
export async function waitMs(page: Page, ms: number): Promise<void> {
  await page.evaluate((t) => new Promise<void>((r) => setTimeout(r, t)), ms);
}

export function readPng(path: string): { width: number; height: number; data: Buffer } {
  const p = PNG.sync.read(readFileSync(path));
  return { width: p.width, height: p.height, data: p.data };
}

export interface DiffStats {
  readonly meanAbs: number;
  /** 差異超過 16/255 的像素比例。 */
  readonly changedRatio: number;
  readonly width: number;
  readonly height: number;
}

export function diffStats(aPath: string, bPath: string): DiffStats {
  const a = readPng(aPath);
  const b = readPng(bPath);
  if (a.width !== b.width || a.height !== b.height) throw new Error(`尺寸不同 ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  let sum = 0;
  let changed = 0;
  const n = a.width * a.height;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = Math.max(Math.abs(a.data[o]! - b.data[o]!), Math.abs(a.data[o + 1]! - b.data[o + 1]!), Math.abs(a.data[o + 2]! - b.data[o + 2]!));
    sum += d;
    if (d > 16) changed++;
  }
  return { meanAbs: sum / n, changedRatio: changed / n, width: a.width, height: a.height };
}

/** 並排輸出：左 CLI 基準、中 Runtime、右差異（絕對差放大 4 倍，紅色）。像素差異只作輔助參考。 */
export function writeComparison(cliPath: string, rtPath: string, outPath: string): DiffStats {
  const a = readPng(cliPath);
  const b = readPng(rtPath);
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  const out = new PNG({ width: w * 3, height: h });
  let sum = 0;
  let changed = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ia = (y * a.width + x) * 4;
      const ib = (y * b.width + x) * 4;
      const d = Math.max(Math.abs(a.data[ia]! - b.data[ib]!), Math.abs(a.data[ia + 1]! - b.data[ib + 1]!), Math.abs(a.data[ia + 2]! - b.data[ib + 2]!));
      sum += d;
      if (d > 16) changed++;
      const put = (col: number, r: number, g: number, bl: number): void => {
        const o = (y * out.width + col * w + x) * 4;
        out.data[o] = r;
        out.data[o + 1] = g;
        out.data[o + 2] = bl;
        out.data[o + 3] = 255;
      };
      put(0, a.data[ia]!, a.data[ia + 1]!, a.data[ia + 2]!);
      put(1, b.data[ib]!, b.data[ib + 1]!, b.data[ib + 2]!);
      put(2, Math.min(255, d * 4), 0, 0);
    }
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, PNG.sync.write(out));
  return { meanAbs: sum / (w * h), changedRatio: changed / (w * h), width: w, height: h };
}

/** 把多張圖拼成一張 contact sheet（供人工檢視）。 */
export function writeSheet(paths: readonly string[], outPath: string, cols = 4, scale = 0.5): void {
  const imgs = paths.map(readPng);
  const tw = Math.floor(imgs[0]!.width * scale);
  const th = Math.floor(imgs[0]!.height * scale);
  const rows = Math.ceil(imgs.length / cols);
  const out = new PNG({ width: tw * cols, height: th * rows });
  imgs.forEach((im, i) => {
    const ox = (i % cols) * tw;
    const oy = Math.floor(i / cols) * th;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const sx = Math.min(im.width - 1, Math.floor(x / scale));
        const sy = Math.min(im.height - 1, Math.floor(y / scale));
        const si = (sy * im.width + sx) * 4;
        const o = ((oy + y) * out.width + ox + x) * 4;
        out.data[o] = im.data[si]!;
        out.data[o + 1] = im.data[si + 1]!;
        out.data[o + 2] = im.data[si + 2]!;
        out.data[o + 3] = 255;
      }
    }
  });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, PNG.sync.write(out));
}

export interface VariantsFile {
  compositorResolution: number;
  variants: Array<{ id: string; label: string; appearance: Record<string, unknown>; options: Record<string, unknown> }>;
}

export function loadVariants(): VariantsFile {
  return { compositorResolution: SPIKE_COMPOSITOR_RESOLUTION, variants: SPIKE_VARIANTS.map((v) => ({ ...v })) } as unknown as VariantsFile;
}

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 裁切 PNG 區域並輸出。 */
export function cropPng(srcPath: string, r: Region, outPath: string, scale = 1): void {
  const s = readPng(srcPath);
  const ow = Math.floor(r.w * scale);
  const oh = Math.floor(r.h * scale);
  const out = new PNG({ width: ow, height: oh });
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const sx = Math.min(s.width - 1, r.x + Math.floor(x / scale));
      const sy = Math.min(s.height - 1, r.y + Math.floor(y / scale));
      const si = (sy * s.width + sx) * 4;
      const o = (y * ow + x) * 4;
      out.data[o] = s.data[si]!;
      out.data[o + 1] = s.data[si + 1]!;
      out.data[o + 2] = s.data[si + 2]!;
      out.data[o + 3] = 255;
    }
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, PNG.sync.write(out));
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** 區域內與目標色（各通道差 ≤ tol）接近的像素數與質心。 */
export function colorStats(path: string, r: Region, hex: string, tol: number): { count: number; cx: number | null; cy: number | null } {
  const p = readPng(path);
  const [tr, tg, tb] = hexToRgb(hex);
  let count = 0;
  let sx = 0;
  let sy = 0;
  for (let y = r.y; y < Math.min(p.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(p.width, r.x + r.w); x++) {
      const o = (y * p.width + x) * 4;
      if (Math.abs(p.data[o]! - tr) <= tol && Math.abs(p.data[o + 1]! - tg) <= tol && Math.abs(p.data[o + 2]! - tb) <= tol) {
        count++;
        sx += x;
        sy += y;
      }
    }
  }
  return { count, cx: count ? sx / count : null, cy: count ? sy / count : null };
}

/** 非背景像素的外框（以左上角像素為背景色，各通道差 > tol 視為前景）。 */
export function foregroundBBox(path: string, r: Region, tol = 12): { x0: number; x1: number; width: number; count: number } | null {
  const p = readPng(path);
  const bg = [p.data[0]!, p.data[1]!, p.data[2]!];
  let x0 = Infinity;
  let x1 = -Infinity;
  let count = 0;
  for (let y = r.y; y < Math.min(p.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(p.width, r.x + r.w); x++) {
      const o = (y * p.width + x) * 4;
      if (Math.abs(p.data[o]! - bg[0]!) > tol || Math.abs(p.data[o + 1]! - bg[1]!) > tol || Math.abs(p.data[o + 2]! - bg[2]!) > tol) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
      }
    }
  }
  return count ? { x0, x1, width: x1 - x0 + 1, count } : null;
}

/** 區域內最暗（r+g+b < sumMax）像素的平均顏色。 */
export function darkAverage(path: string, r: Region, sumMax = 200): { count: number; avg: [number, number, number] | null } {
  const p = readPng(path);
  let n = 0;
  const a = [0, 0, 0];
  for (let y = r.y; y < Math.min(p.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(p.width, r.x + r.w); x++) {
      const o = (y * p.width + x) * 4;
      if (p.data[o]! + p.data[o + 1]! + p.data[o + 2]! < sumMax) {
        n++;
        a[0]! += p.data[o]!;
        a[1]! += p.data[o + 1]!;
        a[2]! += p.data[o + 2]!;
      }
    }
  }
  return { count: n, avg: n ? [a[0]! / n, a[1]! / n, a[2]! / n] : null };
}
