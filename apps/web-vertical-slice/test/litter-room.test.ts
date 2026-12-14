/**
 * SCR-ADOPT-03 暖暖育兒房 view-model（#202）：錨點、選取同步、怪癖遮罩、E1 彩蛋、胎數膠囊與第 3 胎鎖定、manifest 一致性；
 * 另含 naming.ts 隨機貓名字庫與 r1.ts 放棄確認框文案。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KittenView, R1LitterStatus } from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import { isValidPetName } from '../../../packages/game-core/src/index';
import {
  ADOPT_LABEL,
  HIDDEN_QUIRKS_LABEL,
  LITTER_ROOM_ASSET_PATHS,
  LITTER_ROOM_BASE_ASPECT,
  LITTER_ROOM_KITTEN_ANCHORS,
  LITTER_ROOM_PARENT_ANCHORS,
  NEXT_LITTER_LOCKED_HINT,
  buildLitterRoomView,
  createLitterRoomState,
  easterEggBannerText,
  litterCapsuleText,
  litterRoomKittenAnchors,
  nextLitterControl,
  selectLitterKitten,
} from '../src/view-model/litter-room';
import { validatePetName } from '@shinuan/adoption-flow';
import { PET_NAME_MAX_LENGTH_HINT, RANDOM_PET_NAMES, getPetNameErrorMessage, pickNextRandomPetName } from '../src/view-model/naming';
import { ABANDON_CONFIRM_TEXT } from '../src/view-model/r1';

type Egg = 'rare_male_calico' | 'rare_male_tortoiseshell';

function kitten(index: number, opts: { quirks?: boolean; eggs?: Egg[] } = {}): KittenView {
  return {
    dataSource: 'FIXTURE-CORE',
    kitten: {
      kittenId: `seed#kitten-${index}`,
      kittenIndex: index,
      genetics: { gender: index % 2 === 0 ? 'male' : 'female', appearance: { coatPattern: 'solid' }, coatLength: 'short', ...(opts.eggs === undefined ? {} : { easterEggs: opts.eggs }) },
      basePersonality: {},
      geneticsSummaryTags: [],
      hasHiddenQuirks: opts.quirks ?? false,
    },
    placeholderWarnings: [],
  } as unknown as KittenView;
}

const litterOf = (n: number): KittenView[] => Array.from({ length: n }, (_, i) => kitten(i));

const status = (remaining: number, testMode = false): R1LitterStatus =>
  ({ limit: 3, localDate: '2026-12-14', littersGeneratedToday: 3 - remaining, remainingLitters: remaining, rollbackDetected: false, hasPendingLitter: true, canGenerateLitter: remaining > 0, canAbandonPendingLitter: remaining > 0, testMode }) as R1LitterStatus;

describe('錨點與基準比例', () => {
  it('基準 768×1376；父母 2 個、小貓 5 個，小貓 scale 皆小於父母', () => {
    expect(LITTER_ROOM_BASE_ASPECT).toEqual({ width: 768, height: 1376 });
    expect(LITTER_ROOM_PARENT_ANCHORS.map((a) => a.role)).toEqual(['father', 'mother']);
    expect(LITTER_ROOM_PARENT_ANCHORS.filter((a) => a.hasSleepZzz).length).toBe(1);
    expect(LITTER_ROOM_KITTEN_ANCHORS.length).toBe(5);
    const minParent = Math.min(...LITTER_ROOM_PARENT_ANCHORS.map((a) => a.scale));
    for (const a of LITTER_ROOM_KITTEN_ANCHORS) expect(a.scale).toBeLessThan(minParent);
    for (const a of [...LITTER_ROOM_PARENT_ANCHORS, ...LITTER_ROOM_KITTEN_ANCHORS]) {
      expect(a.xPct).toBeGreaterThanOrEqual(0);
      expect(a.xPct).toBeLessThanOrEqual(100);
      expect(a.yPct).toBeGreaterThanOrEqual(25);
      expect(a.yPct).toBeLessThanOrEqual(85);
    }
  });
  it('3／4／5 隻依序取前 3／4／5 個錨點；前 3 個重心平衡（左右對稱＋中間）', () => {
    for (const n of [3, 4, 5]) expect(litterRoomKittenAnchors(n)).toEqual(LITTER_ROOM_KITTEN_ANCHORS.slice(0, n));
    const [a, b, c] = litterRoomKittenAnchors(3);
    expect(a!.xPct + b!.xPct).toBe(100);
    expect(c!.xPct).toBe(50);
    expect(litterRoomKittenAnchors(9).length).toBe(5);
  });
});

describe('同胎選取與畫面模型', () => {
  it('進房預設選第 1 隻；房內與頭像列共用選取函式，100% 同步', () => {
    for (const n of [3, 4, 5]) {
      const ks = litterOf(n);
      let s = createLitterRoomState(ks);
      expect(s.selectedKittenId).toBe('seed#kitten-0');
      let v = buildLitterRoomView(s, ks, status(2));
      expect(v.slots.length).toBe(n);
      expect(v.avatarRow.length).toBe(5);
      expect(v.avatarRow.filter((x) => x !== null).length).toBe(n);
      s = selectLitterKitten(s, ks, `seed#kitten-${n - 1}`);
      v = buildLitterRoomView(s, ks, status(2));
      expect(v.slots.filter((x) => x.selected).map((x) => x.kittenId)).toEqual([`seed#kitten-${n - 1}`]);
      expect(v.avatarRow.filter((x) => x?.selected).map((x) => x!.kittenId)).toEqual([`seed#kitten-${n - 1}`]);
      expect(v.infoCard?.kittenId).toBe(`seed#kitten-${n - 1}`);
      expect(v.slots.filter((x) => !x.selected).every((x) => x.opacity === 0.78)).toBe(true);
      expect(selectLitterKitten(s, ks, 'unknown')).toBe(s);
    }
  });
  it('指定 preferredKittenId（命名先再看看回房）聚焦該隻；未知 id 退回第 1 隻', () => {
    const ks = litterOf(4);
    expect(createLitterRoomState(ks, 'seed#kitten-2').selectedKittenId).toBe('seed#kitten-2');
    expect(createLitterRoomState(ks, 'nope').selectedKittenId).toBe('seed#kitten-0');
    expect(createLitterRoomState([]).selectedKittenId).toBeNull();
  });
  it('副標與標題文字', () => {
    const v = buildLitterRoomView(createLitterRoomState(litterOf(4)), litterOf(4), status(2));
    expect([v.title, v.subtitle, v.adoptLabel]).toEqual(['暖暖育兒房', '✨ 誕生了 4 隻小貓！', ADOPT_LABEL]);
  });
});

describe('怪癖遮罩（AC-03）', () => {
  it('僅依 hasHiddenQuirks 顯示「✨ 有神秘小習慣」，不外洩其他怪癖資訊', () => {
    const ks = [kitten(0, { quirks: true }), kitten(1), kitten(2)];
    let s = createLitterRoomState(ks);
    const on = buildLitterRoomView(s, ks, null).infoCard!;
    expect(on.quirkLabel).toBe(HIDDEN_QUIRKS_LABEL);
    expect(HIDDEN_QUIRKS_LABEL).toBe('✨ 有神秘小習慣');
    s = selectLitterKitten(s, ks, 'seed#kitten-1');
    expect(buildLitterRoomView(s, ks, null).infoCard!.quirkLabel).toBeNull();
    expect(JSON.stringify(on)).not.toMatch(/quirks"\s*:\s*\[/);
  });
});

describe('E1 彩蛋偵測與初次慶祝', () => {
  it('rare_male_calico／rare_male_tortoiseshell 文案；非彩蛋為 null', () => {
    expect(easterEggBannerText(kitten(0, { eggs: ['rare_male_calico'] }))).toBe('幸運彩蛋！極罕見的招財公三花誕生了！');
    expect(easterEggBannerText(kitten(0, { eggs: ['rare_male_tortoiseshell'] }))).toBe('幸運彩蛋！極罕見的招財公玳瑁誕生了！');
    expect(easterEggBannerText(kitten(0))).toBeNull();
  });
  it('初次點中觸發慶祝，重複點選同一隻不重複；進房預設聚焦若本身即彩蛋貓亦觸發', () => {
    const ks = [kitten(0), kitten(1, { eggs: ['rare_male_calico'] }), kitten(2)];
    let s = createLitterRoomState(ks);
    expect(s.celebration).toBeNull();
    s = selectLitterKitten(s, ks, 'seed#kitten-1');
    expect(s.celebration).toEqual({ kittenId: 'seed#kitten-1', text: '幸運彩蛋！極罕見的招財公三花誕生了！' });
    const v = buildLitterRoomView(s, ks, null);
    expect(v.infoCard!.isEasterEgg).toBe(true);
    expect(v.avatarRow[1]!.isEasterEgg).toBe(true);
    s = selectLitterKitten(s, ks, 'seed#kitten-2');
    expect(s.celebration).toBeNull();
    s = selectLitterKitten(s, ks, 'seed#kitten-1');
    expect(s.celebration).toBeNull();
    const first = createLitterRoomState([kitten(0, { eggs: ['rare_male_tortoiseshell'] }), kitten(1), kitten(2)]);
    expect(first.celebration?.kittenId).toBe('seed#kitten-0');
    expect(selectLitterKitten(first, [kitten(0, { eggs: ['rare_male_tortoiseshell'] }), kitten(1), kitten(2)], 'seed#kitten-0').celebration).toBeNull();
  });
});

describe('胎數膠囊與第 3 胎鎖定', () => {
  it('正式模式 今日第 used/limit 胎（夾在 1..limit）；測試模式 今日不限胎（測試）；null 為 null', () => {
    expect(litterCapsuleText(status(2))).toBe('今日第 1/3 胎');
    expect(litterCapsuleText(status(1))).toBe('今日第 2/3 胎');
    expect(litterCapsuleText(status(0))).toBe('今日第 3/3 胎');
    expect(litterCapsuleText(status(3))).toBe('今日第 1/3 胎');
    expect(litterCapsuleText(status(0, true))).toBe('今日不限胎（測試）');
    expect(litterCapsuleText(null)).toBeNull();
  });
  it('第 3 胎（非測試且剩餘 ≤ 0）鎖定並帶提示；第 1、2 胎／測試模式／null 不鎖', () => {
    expect(nextLitterControl(status(0))).toEqual({ label: '尋找下一段緣分', disabled: true, lockedHint: NEXT_LITTER_LOCKED_HINT });
    expect(NEXT_LITTER_LOCKED_HINT).toBe('今日免費 3 胎已用完，這胎寶貝會一直等你帶回家喔！');
    for (const s of [status(1), status(2), status(0, true), null]) {
      expect(nextLitterControl(s).disabled).toBe(false);
      expect(nextLitterControl(s).lockedHint).toBeNull();
    }
  });
});

describe('naming.ts 隨機取名字庫與 r1.ts 文案', () => {
  it('30～40 個、不重複、全數通過 isValidPetName', () => {
    expect(RANDOM_PET_NAMES.length).toBeGreaterThanOrEqual(30);
    expect(RANDOM_PET_NAMES.length).toBeLessThanOrEqual(40);
    expect(new Set(RANDOM_PET_NAMES).size).toBe(RANDOM_PET_NAMES.length);
    for (const n of RANDOM_PET_NAMES) expect(isValidPetName(n)).toBe(true);
    expect(PET_NAME_MAX_LENGTH_HINT).toBe('1～12 個字');
  });
  it('pickNextRandomPetName 確定性、避開當前輸入、輪換不卡住', () => {
    expect(pickNextRandomPetName('', 0)).toBe(RANDOM_PET_NAMES[0]);
    expect(pickNextRandomPetName('', 0)).toBe(pickNextRandomPetName('', 0));
    expect(pickNextRandomPetName(RANDOM_PET_NAMES[0]!, 0)).toBe(RANDOM_PET_NAMES[1]);
    expect(pickNextRandomPetName(`  ${RANDOM_PET_NAMES[5]!}  `, 5)).toBe(RANDOM_PET_NAMES[6]);
    expect(pickNextRandomPetName('', RANDOM_PET_NAMES.length + 3)).toBe(RANDOM_PET_NAMES[3]);
    expect(pickNextRandomPetName('', -1)).toBe(RANDOM_PET_NAMES[RANDOM_PET_NAMES.length - 1]);
    let name = '';
    const seen = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const next = pickNextRandomPetName(name, i);
      expect(next).not.toBe(name);
      expect(isValidPetName(next)).toBe(true);
      seen.add(next);
      name = next;
    }
    expect(seen.size).toBeGreaterThan(10);
  });
  it('getPetNameErrorMessage：空白／超過 12 字／控制字元／Bidi 字元皆有中文提示，合法（含 12 字邊界）回傳 null', () => {
    expect(getPetNameErrorMessage('')).toBe('名字不能是空的喔');
    expect(getPetNameErrorMessage('   ')).toBe('名字不能是空的喔');
    expect(getPetNameErrorMessage('一二三四五六七八九十甲乙丙')).toBe('名字最多 12 個字喔');
    expect(getPetNameErrorMessage('小\u0007貓')).toBe('名字不能包含控制字元喔');
    expect(getPetNameErrorMessage('小‮貓')).toBe('名字不能包含特殊方向字元喔');
    expect(getPetNameErrorMessage('一二三四五六七八九十甲乙')).toBeNull();
    expect(getPetNameErrorMessage('  麻糬  ')).toBeNull();
    for (const n of RANDOM_PET_NAMES) expect(getPetNameErrorMessage(n)).toBeNull();
    // 與 validatePetName 單一真相一致
    for (const s of ['', ' ', 'a', '小‮貓', '小\u0000貓', '一二三四五六七八九十甲乙丙', '一二三四五六七八九十甲乙']) {
      expect(getPetNameErrorMessage(s) === null).toBe(validatePetName(s) === null);
    }
  });
  it('放棄確認框文案對齊 SPEC-ADOPT-01 §2.2.3', () => {
    expect(ABANDON_CONFIRM_TEXT).toBe('此胎貓咪將由其他玩家領養，確定要尋找下一段緣分嗎？');
  });
});

describe('manifest.json 資產路徑一致性（D0）', () => {
  const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'assets', 'scene', 'manifest.json'), 'utf8')) as { assets: Array<{ path: string }> };
  const paths = new Set(manifest.assets.map((a) => a.path));
  it('育兒房與命名彈窗引用之背景與圖示皆登錄於 assets/scene/manifest.json', () => {
    const list = Object.values(LITTER_ROOM_ASSET_PATHS);
    expect(list.length).toBe(10);
    for (const p of list) expect(paths.has(p), p).toBe(true);
  });
});
