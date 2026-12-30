/** SHINUAN-UI-POLISH-01 A 組（D-UP-01～04、06）：共用純函式與畫面原始碼文字檢查。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KITTEN_PLAY_FRAMES, RAISED_KITTEN_ANCHORS, adoptPick, backDialogKind, kittenPlayTiming } from '../src/view-model/adoption-ux';
import { LITTER_ROOM_KITTEN_ANCHORS, LITTER_ROOM_PARENT_ANCHORS } from '../src/view-model/litter-room';

const read = (...p: string[]): string => readFileSync(join(import.meta.dirname, '..', 'src', ...p), 'utf8');

describe('D-UP-04／06 育兒房', () => {
  it('選定一律選取該隻（不取消），返回仍走 chosen 確認框', () => {
    expect(adoptPick('a')).toEqual({ focusedId: null, pickedId: 'a' });
    expect(backDialogKind(adoptPick('a'))).toBe('chosen');
  });
  it('各隻節奏錯開；姿勢頭尾歸零且只有位置與旋轉', () => {
    const t = [0, 1, 2, 3, 4].map(kittenPlayTiming);
    expect(new Set(t.map((x) => x.delayMs)).size).toBe(5);
    const [first, last] = [KITTEN_PLAY_FRAMES[0]!, KITTEN_PLAY_FRAMES[KITTEN_PLAY_FRAMES.length - 1]!];
    expect({ ...first, at: 1 }).toEqual(last);
    for (const f of KITTEN_PLAY_FRAMES) expect(Object.keys(f).sort()).toEqual(['at', 'lift', 'rotateDeg', 'shift']);
  });
  it('爸媽明顯大於小貓', () => {
    const minParent = Math.min(...LITTER_ROOM_PARENT_ANCHORS.map((a) => a.scale));
    for (const a of [...LITTER_ROOM_KITTEN_ANCHORS, ...RAISED_KITTEN_ANCHORS]) expect(a.scale * 1.3).toBeLessThan(minParent);
  });
});

describe('畫面文字與結構', () => {
  const litter = read('screens', 'litter-room.tsx');
  const css = read('styles', 'app.css');
  it('D-UP-02／03 配對頁與貓屋', () => {
    const hub = read('screens', 'hub.tsx');
    expect(hub).toContain('寶寶預測');
    expect(hub).toContain('迎接小寶貝');
    for (const gone of ['這對爸媽的', '迎接一胎小貓', 'hub-swap-icon', '↻\n']) expect(hub).not.toContain(gone);
    const room = read('screens', 'cat-room.tsx');
    expect(room).not.toContain('breedLabel}');
    expect(room).not.toContain('FOCUS_CANCEL_LABEL');
  });
  it('D-UP-04～06 育兒房與命名', () => {
    for (const text of ['litter-parent-role-', 'naming-personality', '再想想', '帶牠回家 ♥', '--kitten-delay']) expect(litter).toContain(text);
    for (const gone of ['btn-adopt', '帶牠回家 →', 'sibling-notice', '隨機取名 ', '🎲', '先再看看', '確定帶牠回家']) expect(litter).not.toContain(gone);
    expect(css).toContain('@keyframes kitten-play');
    expect(css.slice(css.lastIndexOf('prefers-reduced-motion', css.indexOf('@keyframes kitten-play') + 2000))).toContain('.litter-cat .catroom-cat-img');
  });
});
