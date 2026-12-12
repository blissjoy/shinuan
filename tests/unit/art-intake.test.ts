// SHINUAN-ART-INTAKE-01（#179）PR-2｜入庫腳本 intake.mjs 單元測試。
// 影像皆為程式合成之測試夾具；不讀 Dropbox，寫檔只寫入 os.tmpdir() 下的暫存目錄並於測試後刪除。

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { splitMidline } from '../../scripts/art-pipeline/algorithms.mjs';
import { OUTPUT_NAME_PATTERN, targetAnchorFor } from '../../scripts/art-pipeline/catalog.mjs';
import { encodePng, sha256 } from '../../scripts/art-pipeline/image-io.mjs';
import {
  EXOTIC_DIR,
  IN_PLACE_TARGET_ANCHOR_IDS,
  OUTPUT_IDS,
  SOURCE_CATALOG,
  analyzePair,
  checkMaskOutputs,
  checkMidlineClear,
  checkOutputName,
  checkRecombine,
  checkSideBBox,
  checkSourceBytes,
  checkSourceImage,
  checkSourceStable,
  main,
  pairOutputParts,
  planIntake,
} from '../../scripts/art-pipeline/intake.mjs';

type Img = { width: number; height: number; data: Uint8Array };

const tempDirs: string[] = [];
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
});
function makeTemp(): string {
  const d = mkdtempSync(join(tmpdir(), 'shinuan-intake-'));
  tempDirs.push(d);
  return d;
}

/** 建立全透明空白 RGBA 影像。 */
function createImage(width: number, height: number): Img {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

function setPx(img: Img, x: number, y: number, rgba: [number, number, number, number]): void {
  img.data.set(rgba, (y * img.width + x) * 4);
}

function fillRect(img: Img, x0: number, y0: number, x1: number, y1: number, rgba: [number, number, number, number]): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) setPx(img, x, y, rgba);
}

/** 合格成對件：左右各一塊內容，中線帶（x 510..513）全透明。 */
function goodPair(): Img {
  const img = createImage(1024, 1024) as Img;
  fillRect(img, 100, 200, 300, 400, [200, 100, 50, 255]);
  fillRect(img, 700, 200, 900, 400, [50, 100, 200, 255]);
  return img;
}

const ID_L = 'ear_L__folded_tip__fur_base';
const ID_R = 'ear_R__folded_tip__fur_base';

describe('清冊', () => {
  it('73 張來源、85 張輸出，檔名唯一且符合規則、不與 exotic_flat_face 重複', () => {
    expect(SOURCE_CATALOG).toHaveLength(73);
    expect(OUTPUT_IDS).toHaveLength(85);
    expect(new Set(OUTPUT_IDS).size).toBe(85);
    expect(SOURCE_CATALOG.filter((s) => s.split === 'pair')).toHaveLength(12);
    expect(OUTPUT_IDS.filter((id) => id.split('__')[2]?.startsWith('mask_'))).toHaveLength(38);
    const exotic = new Set(readdirSync(EXOTIC_DIR));
    for (const id of OUTPUT_IDS) {
      expect(OUTPUT_NAME_PATTERN.test(id)).toBe(true);
      expect(exotic.has(`${id}.png`)).toBe(false);
    }
    for (const s of SOURCE_CATALOG) {
      expect(s.path).toBe(`art-assets/batches/${s.batchDir.split('/')[2]}/cutouts/${s.name}.png`);
    }
  });

  it('成對命名：ear_pair／arm_pair／leg_pair 去 _pair，eye_socket 直接加 _L／_R', () => {
    expect(pairOutputParts('ear_pair')).toEqual(['ear_L', 'ear_R']);
    expect(pairOutputParts('arm_pair')).toEqual(['arm_L', 'arm_R']);
    expect(pairOutputParts('leg_pair')).toEqual(['leg_L', 'leg_R']);
    expect(pairOutputParts('eye_socket')).toEqual(['eye_socket_L', 'eye_socket_R']);
    const ear = SOURCE_CATALOG.find((s) => s.name === 'ear_pair__folded_tip__fur_base');
    expect(ear?.outputs).toEqual([ID_L, ID_R]);
  });
});

describe('成對件檢查（正向）', () => {
  it('合格成對件：切分後無損重組成立、左右 bbox 正確', () => {
    const img = goodPair();
    expect(checkSourceImage('p.png', img)).toEqual([]);
    expect(checkMidlineClear('p.png', img)).toEqual([]);
    const [l, r] = splitMidline(img) as [Img, Img];
    expect(checkRecombine('p.png', img, l, r)).toEqual([]);
    expect(checkSideBBox(ID_L, l, ID_R, r)).toEqual([]);
    expect(analyzePair('p.png', img, [ID_L, ID_R]).errors).toEqual([]);
  });

  it('合格單件：檔頭為 1024x1024、bitDepth 8、colorType 6', () => {
    expect(checkSourceBytes('s.png', encodePng(goodPair()))).toEqual([]);
  });
});

describe('阻擋條件（負向，錯誤須含檔名）', () => {
  it('中線帶有不透明像素（k=2：x=510..513 皆擋，509 與 514 不擋）', () => {
    for (const x of [510, 511, 512, 513]) {
      const img = goodPair();
      setPx(img, x, 50, [1, 2, 3, 1]);
      const errors = checkMidlineClear('mid.png', img);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('mid.png');
    }
    for (const x of [509, 514]) {
      const img = goodPair();
      setPx(img, x, 50, [1, 2, 3, 255]);
      expect(checkMidlineClear('mid.png', img)).toEqual([]);
    }
    const bad = goodPair();
    setPx(bad, 511, 50, [1, 2, 3, 255]);
    expect(analyzePair('mid.png', bad, [ID_L, ID_R]).errors.some((e) => e.includes('mid.png') && e.includes('中線'))).toBe(true);
  });

  it('_L 或 _R 竄改一個像素後重組不符', () => {
    const img = goodPair();
    const [l, r] = splitMidline(img) as [Img, Img];
    setPx(l, 150, 250, [201, 100, 50, 255]);
    const e1 = checkRecombine('tamper.png', img, l, r);
    expect(e1.length).toBeGreaterThan(0);
    expect(e1[0]).toContain('tamper.png');
    const [l2, r2] = splitMidline(img) as [Img, Img];
    setPx(r2, 800, 300, [50, 100, 201, 255]);
    const e2 = checkRecombine('tamper.png', img, l2, r2);
    expect(e2.length).toBeGreaterThan(0);
    expect(e2[0]).toContain('tamper.png');
    // 左右件互相重疊也要擋
    const [l3, r3] = splitMidline(img) as [Img, Img];
    setPx(l3, 800, 300, [50, 100, 200, 255]);
    expect(checkRecombine('tamper.png', img, l3, r3).some((e) => e.includes('重疊'))).toBe(true);
  });

  it('bbox 越界：_L 有像素在 x >= 512，或 _R 有像素在 x < 512', () => {
    const img = goodPair();
    const [l, r] = splitMidline(img) as [Img, Img];
    setPx(l, 600, 10, [1, 1, 1, 255]);
    const e1 = checkSideBBox(ID_L, l, ID_R, r);
    expect(e1).toHaveLength(1);
    expect(e1[0]).toContain(ID_L);
    const [l2, r2] = splitMidline(img) as [Img, Img];
    setPx(r2, 100, 10, [1, 1, 1, 255]);
    const e2 = checkSideBBox(ID_L, l2, ID_R, r2);
    expect(e2).toHaveLength(1);
    expect(e2[0]).toContain(ID_R);
  });

  it('_L 或 _R 為空', () => {
    const empty = createImage(1024, 1024) as Img;
    const [l, r] = splitMidline(goodPair()) as [Img, Img];
    const e1 = checkSideBBox(ID_L, empty, ID_R, r);
    expect(e1).toHaveLength(1);
    expect(e1[0]).toContain(ID_L);
    const e2 = checkSideBBox(ID_L, l, ID_R, empty);
    expect(e2).toHaveLength(1);
    expect(e2[0]).toContain(ID_R);
  });

  it('尺寸不是 1024x1024', () => {
    const bytes = encodePng(createImage(8, 8));
    const e1 = checkSourceBytes('small.png', bytes);
    expect(e1.some((e) => e.includes('small.png') && e.includes('尺寸'))).toBe(true);
    const e2 = checkSourceImage('small.png', createImage(8, 8));
    expect(e2.some((e) => e.includes('small.png') && e.includes('尺寸'))).toBe(true);
  });

  it('colorType 不是 6、bitDepth 不是 8、非 PNG', () => {
    const base = Buffer.from(encodePng(goodPair()));
    const rgb = Buffer.from(base);
    rgb[25] = 2;
    const e1 = checkSourceBytes('rgb.png', rgb);
    expect(e1).toHaveLength(1);
    expect(e1[0]).toContain('rgb.png');
    expect(e1[0]).toContain('colorType');
    const deep = Buffer.from(base);
    deep[24] = 16;
    expect(checkSourceBytes('deep.png', deep).some((e) => e.includes('bitDepth'))).toBe(true);
    const e3 = checkSourceBytes('junk.png', Buffer.from('not a png at all, definitely not a png file'));
    expect(e3).toHaveLength(1);
    expect(e3[0]).toContain('junk.png');
  });

  it('輸出檔名不合 OUTPUT_NAME_PATTERN', () => {
    for (const bad of ['Ear_L__x__y', 'ear_L__x', 'ear-L__x__y', 'ear_L__X__y']) {
      const errors = checkOutputName(bad, new Set());
      expect(errors.some((e) => e.includes(bad) && e.includes('OUTPUT_NAME_PATTERN'))).toBe(true);
    }
    expect(checkOutputName(ID_L, new Set())).toEqual([]);
  });

  it('與 exotic_flat_face 檔名重複', () => {
    const errors = checkOutputName('head__flat_face__linework', new Set(readdirSync(EXOTIC_DIR)));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('head__flat_face__linework');
    expect(errors[0]).toContain('重複');
  });

  it('來源雜湊前後不一致', () => {
    expect(checkSourceStable('x.png', 'a', 'a')).toEqual([]);
    const errors = checkSourceStable('x.png', 'a', 'b');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('x.png');
  });
});

describe('可重現', () => {
  it('同一合成圖兩次 encodePng 位元組相等', () => {
    const img = goodPair();
    const a = encodePng(img);
    const b = encodePng(img);
    expect(Buffer.compare(a, b)).toBe(0);
    expect(sha256(a)).toBe(sha256(b));
    const [l] = splitMidline(img) as [Img, Img];
    expect(Buffer.compare(encodePng(l), encodePng(l))).toBe(0);
  });
});

describe('planIntake 單件', () => {
  it('合格單件：輸出位元組等於來源（原樣複製）', () => {
    const root = makeTemp();
    const entry = SOURCE_CATALOG.find((s) => s.split === 'none')!;
    const bytes = encodePng(goodPair());
    const abs = join(root, ...entry.path.split('/'));
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, bytes);
    const plan = planIntake(root, { catalog: [entry] });
    expect(plan.errors).toEqual([]);
    expect(plan.outputs).toHaveLength(1);
    const first = plan.outputs[0]!;
    expect(Buffer.compare(first.bytes, bytes)).toBe(0);
    expect(first.record.sha256).toBe(sha256(bytes));
  });

  it('全透明單件列為阻擋錯誤並含檔名', () => {
    const root = makeTemp();
    const entry = SOURCE_CATALOG.find((s) => s.split === 'none')!;
    const abs = join(root, ...entry.path.split('/'));
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, encodePng(createImage(1024, 1024)));
    const plan = planIntake(root, { catalog: [entry] });
    expect(plan.outputs).toHaveLength(0);
    expect(plan.errors.length).toBeGreaterThan(0);
    expect(plan.errors.some((e) => e.includes(`${entry.name}.png`) && e.includes('全透明'))).toBe(true);
  });
});

describe('batch-06 遮罩檢核 checkMaskOutputs', () => {
  const FUR = 'head__standard_round__fur_base';
  const MASK = 'head__standard_round__mask_tabby_mackerel';
  const CA = 'head__standard_round__mask_calico_patch_a';
  const CB = 'head__standard_round__mask_calico_patch_b';
  // checkMaskOutputs 只讀 id 與 bytes；其餘 PlannedOutput 欄位（file、record）此處不需要
  const out = (id: string, img: Img) => ({ id, bytes: encodePng(img) }) as unknown as Parameters<typeof checkMaskOutputs>[0][number];
  const block = (x0: number, x1: number): Img => {
    const img = createImage(1024, 1024) as Img;
    fillRect(img, x0, 200, x1, 400, [1, 2, 3, 255]);
    return img;
  };

  it('合格遮罩（在 fur_base 範圍內、非空、a／b 互斥）無錯誤', () => {
    expect(
      checkMaskOutputs([out(FUR, block(100, 900)), out(MASK, block(100, 300)), out(CA, block(100, 300)), out(CB, block(700, 900))]),
    ).toEqual([]);
  });

  it('① 尺寸不是 1024x1024 的遮罩被擋', () => {
    const errors = checkMaskOutputs([out(FUR, block(100, 900)), out(MASK, createImage(8, 8) as Img)]);
    expect(errors.some((e) => e.includes(`${MASK}.png`) && e.includes('1024x1024'))).toBe(true);
  });

  it('② 全透明（空）遮罩被擋', () => {
    const errors = checkMaskOutputs([out(FUR, block(100, 900)), out(MASK, createImage(1024, 1024) as Img)]);
    expect(errors.some((e) => e.includes(`${MASK}.png`) && e.includes('nz = 0'))).toBe(true);
  });

  it('③ 遮罩在 fur_base alpha 為 0 處有 alpha 則被擋；缺 fur_base 亦被擋', () => {
    const errors = checkMaskOutputs([out(FUR, block(100, 300)), out(MASK, block(100, 400))]);
    expect(errors.some((e) => e.includes(`${MASK}.png`) && e.includes('溢邊'))).toBe(true);
    const missing = checkMaskOutputs([out(MASK, block(100, 300))]);
    expect(missing.some((e) => e.includes('fur_base'))).toBe(true);
  });

  it('④ calico_patch_a 與 b 有 alpha>=128 重疊像素被擋；缺配對 b 亦被擋', () => {
    const errors = checkMaskOutputs([out(FUR, block(100, 900)), out(CA, block(100, 400)), out(CB, block(300, 600))]);
    expect(errors.some((e) => e.includes('重疊像素'))).toBe(true);
    const missing = checkMaskOutputs([out(FUR, block(100, 900)), out(CA, block(100, 400))]);
    expect(missing.some((e) => e.includes('mask_calico_patch_b'))).toBe(true);
  });
});

describe('CLI main(argv)', () => {
  function silentIo() {
    const out: string[] = [];
    const err: string[] = [];
    return { out, err, io: { log: (m: string) => out.push(m), error: (m: string) => err.push(m) } };
  }

  it('缺 --source 回傳非零', () => {
    const { io, err } = silentIo();
    const outDir = join(makeTemp(), 'out');
    expect(main(['build', '--out', outDir], io)).not.toBe(0);
    expect(err.join('\n')).toContain('--source');
    expect(existsSync(outDir)).toBe(false);
  });

  it('輸出目錄已存在且非空時 build 回傳非零且不覆寫', () => {
    const { io } = silentIo();
    const outDir = makeTemp();
    writeFileSync(join(outDir, 'keep.txt'), 'keep');
    expect(main(['build', '--source', makeTemp(), '--out', outDir], io)).not.toBe(0);
    expect(readdirSync(outDir)).toEqual(['keep.txt']);
    expect(readFileSync(join(outDir, 'keep.txt'), 'utf8')).toBe('keep');
  });

  it('輸出路徑是既有檔案時 build 與 verify 皆回傳非零', () => {
    const outFile = join(makeTemp(), 'out.txt');
    writeFileSync(outFile, 'file');
    for (const cmd of ['build', 'verify']) {
      const { io, err } = silentIo();
      expect(main([cmd, '--source', makeTemp(), '--out', outFile], io)).not.toBe(0);
      expect(err.join('\n')).toContain('不是目錄');
    }
    expect(readFileSync(outFile, 'utf8')).toBe('file');
  });

  it('來源缺檔時回傳非零、列出缺少的檔名，且輸出目錄未寫出任何檔案', () => {
    const { io, err } = silentIo();
    const src = makeTemp();
    const outDir = join(makeTemp(), 'out');
    expect(main(['build', '--source', src, '--out', outDir], io)).not.toBe(0);
    const text = err.join('\n');
    expect(text).toContain('ear_pair__folded_tip__fur_base.png');
    expect(text).toContain('mouth_expr__yawn__linework.png');
    expect(existsSync(outDir) && readdirSync(outDir).length > 0).toBe(false);
  });

  it('完整合成來源：build 成功、verify 通過；竄改輸出後 verify 失敗', () => {
    const src = makeTemp();
    const bytes = encodePng(goodPair());
    // calico_patch_a／b 須互斥：a 只佔左塊、b 只佔右塊（皆落在 fur_base 內容範圍內）；其餘沿用合格成對件
    const maskA = createImage(1024, 1024) as Img;
    fillRect(maskA, 100, 200, 300, 400, [200, 100, 50, 255]);
    const maskB = createImage(1024, 1024) as Img;
    fillRect(maskB, 700, 200, 900, 400, [50, 100, 200, 255]);
    const bytesA = encodePng(maskA);
    const bytesB = encodePng(maskB);
    for (const s of SOURCE_CATALOG) {
      const abs = join(src, ...s.path.split('/'));
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, s.name.endsWith('__mask_calico_patch_a') ? bytesA : s.name.endsWith('__mask_calico_patch_b') ? bytesB : bytes);
    }
    const outDir = join(makeTemp(), 'out');
    const a = silentIo();
    expect(main(['build', '--source', src, '--out', outDir], a.io)).toBe(0);
    const files = readdirSync(outDir).sort();
    expect(files).toHaveLength(86);
    expect(files).toContain('manifest.json');
    const manifestText = readFileSync(join(outDir, 'manifest.json'), 'utf8');
    expect(manifestText.endsWith('\n')).toBe(true);
    expect(manifestText).not.toContain('\r');
    expect(manifestText).not.toMatch(/[A-Za-z]:\\/);
    const manifest = JSON.parse(manifestText);
    expect(Object.keys(manifest)).toEqual(['schemaVersion', 'task', 'pipelineVersion', 'canvas', 'anchors', 'catalog', 'assets']);
    expect(manifest.task).toBe('SHINUAN-ART-INTAKE-02');
    expect(manifest.catalog).toEqual({ sources: 73, outputs: 85 });
    expect(manifest.assets.map((x: { id: string }) => x.id)).toEqual([...OUTPUT_IDS]);
    // PO D12：兩件 mouth_expr 記 in_place，其餘 83 件與 targetAnchorFor 深度相等
    expect(IN_PLACE_TARGET_ANCHOR_IDS).toEqual(['mouth_expr__hiss_angry', 'mouth_expr__yawn']);
    for (const x of manifest.assets as { id: string; targetAnchor: unknown }[]) {
      const base = targetAnchorFor(x.id);
      const isD12 = IN_PLACE_TARGET_ANCHOR_IDS.includes(x.id.split('__').slice(0, 2).join('__'));
      expect(x.targetAnchor).toEqual(isD12 ? { ...base, placement: 'in_place' } : base);
    }

    const b = silentIo();
    expect(main(['verify', '--source', src, '--out', outDir], b.io)).toBe(0);

    // 同來源再 build 到另一目錄，輸出位元組相同（可重現）
    const outDir2 = join(makeTemp(), 'out2');
    expect(main(['build', '--source', src, '--out', outDir2], silentIo().io)).toBe(0);
    expect(readFileSync(join(outDir2, 'manifest.json'), 'utf8')).toBe(manifestText);

    // 竄改一張輸出後 verify 必須失敗並列出檔名
    const target = `${ID_L}.png`;
    writeFileSync(join(outDir, target), encodePng(createImage(1024, 1024)));
    const c = silentIo();
    expect(main(['verify', '--source', src, '--out', outDir], c.io)).not.toBe(0);
    expect(c.err.join('\n')).toContain(target);
  }, 120_000);
});
