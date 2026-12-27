/**
 * #390 K-2：鍵盤開著按確定，下一個畫面要從最上方開始。
 * App.tsx 匯入 React Native，純 Node 無法載入；取出不依賴 RN 的 `createNamingScroll` 原文執行。
 */
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8').replaceAll('\r\n', '\n');

interface NamingScroll {
  screen(id: string): void;
  layout(): void;
  drag(): void;
}

function setup() {
  const source = /^function createNamingScroll\([\s\S]*?\n\}$/m.exec(app)?.[0];
  if (source === undefined) throw new Error('App.tsx 沒有 createNamingScroll');
  const create = new Function(`${stripTypeScriptTypes(source)}; return createNamingScroll;`)() as (top: () => void) => NamingScroll;
  let tops = 0;
  return { scroll: create(() => (tops += 1)), tops: () => tops };
}

describe('命名後的捲動位置', () => {
  it.each(['ADOPTED', 'VIEW_KITTEN'])('離開命名畫面到 %s：立刻回頂端，鍵盤稍後收起的版面變化也回頂端', (next) => {
    const { scroll, tops } = setup();
    scroll.screen('NAMING');
    scroll.screen(next);
    expect(tops()).toBe(1);
    scroll.layout(); // 標題列消失
    scroll.layout(); // 鍵盤收起
    expect(tops()).toBe(3);
  });

  it('玩家自己捲動後，版面變化不再重設', () => {
    const { scroll, tops } = setup();
    scroll.screen('NAMING');
    scroll.screen('ADOPTED');
    scroll.drag();
    scroll.layout();
    expect(tops()).toBe(1);
  });

  it('沒經過命名畫面（開 App 直接進首頁、其他換頁）不捲動', () => {
    const { scroll, tops } = setup();
    scroll.screen('ADOPTED');
    scroll.layout();
    scroll.screen('CONFIRM_PAIRING');
    scroll.layout();
    expect(tops()).toBe(0);
  });

  it('停在命名畫面（命名失敗、鍵盤開合）不捲回頂端；再次進入命名後重新計算', () => {
    const { scroll, tops } = setup();
    scroll.screen('NAMING');
    scroll.layout();
    expect(tops()).toBe(0);
    scroll.screen('VIEW_KITTEN');
    scroll.screen('NAMING');
    scroll.layout();
    expect(tops()).toBe(1);
  });

  it('接到 ScrollView：換畫面、版面變化、玩家拖曳', () => {
    expect(app).toContain('useEffect(() => namingScroll.screen(screen), [namingScroll, screen]);');
    expect(app).toMatch(/if \(screen !== 'NAMING'\) \{\s+namingScroll\.layout\(\);\s+return;/);
    expect(app).toContain('onScrollBeginDrag={namingScroll.drag}');
    expect(app).toContain('scrollRef.current?.scrollTo({ y: 0, animated: false })');
  });
});
