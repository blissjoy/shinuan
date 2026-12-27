/** #382：放養畫面的兩個碗、餵食／喝水、提示與確認。開發自測不等於獨立 QA 驗收。 */
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { HomeCareView, HomeState } from '@shinuan/pet-session';

vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Pressable', TextInput: 'TextInput', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'android', select: () => undefined },
  StyleSheet: { create: (s: unknown) => s, absoluteFill: {}, flatten: (s: unknown) => s },
}));
const { AwayFeed } = await import('../src/screens/away-feed');

const empty = { itemId: null, servings: 0, fill: 'empty', freshness: null } as const;
const care: HomeCareView = {
  bowls: { food: { itemId: 'free_basic_kibble', servings: 2, fill: 'half', freshness: 'fresh' }, water: empty },
  traits: { appetite: null, thirst: null },
  streak: { days: 0, fed: false, watered: false, interacted: false },
  valuable: { food: false, water: false },
  doorLocked: true,
};
const idle: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };

function render(patch: Partial<Parameters<typeof AwayFeed>[0]> = {}) {
  const on = { onEat: vi.fn(), onWater: vi.fn(), onBowlButton: vi.fn() };
  const found = new Map<string, Record<string, any>>();
  const images: unknown[] = [];
  const walk = (node: ReactNode): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isValidElement(node)) return;
    const el = node as ReactElement<Record<string, any>>;
    if (el.props.testID !== undefined && !found.has(el.props.testID)) found.set(el.props.testID, el.props);
    if (el.type === 'Image') images.push(el.props.source);
    if (typeof el.type === 'function') walk((el.type as (p: unknown) => ReactNode)(el.props));
    else walk(el.props.children);
  };
  const bowlImages = new Proxy({}, { get: (_, id) => id }) as never;
  walk(AwayFeed({ name: 'Qa3', notificationDenied: false, home: idle, care, bowlImages, notice: null, futureLocked: false, ...on, ...patch }));
  return { found, images, on };
}

describe('放養畫面', () => {
  it('兩個碗依存量顯示圖與文字，報讀讀得出來；資料未到時為空碗', () => {
    const { found, images } = render();
    expect(found.get('away-food_bowl')).toMatchObject({ accessible: true, accessibilityLabel: '飼料：一半' });
    expect(found.get('away-water_bowl')).toMatchObject({ accessible: true, accessibilityLabel: '水：空' });
    expect(new Set(images).size).toBe(2);
    const full = render({ care: { ...care, bowls: { ...care.bowls, food: { ...care.bowls.food, servings: 3, fill: 'full' } } } });
    expect(full.found.get('away-food_bowl')?.accessibilityLabel).toBe('飼料：滿');
    expect(full.images[0]).not.toBe(images[0]);
    expect(render({ care: null }).found.get('away-food_bowl')?.accessibilityLabel).toBe('飼料：空');
  });

  it('餵食、喝水接上動作；存檔版本較新時停用', () => {
    const { found, on } = render();
    expect(found.get('btn-away-eat')).toMatchObject({ label: '餵食', disabled: false });
    expect(found.get('btn-away-water')).toMatchObject({ label: '喝水', disabled: false });
    found.get('btn-away-eat')?.onPress();
    found.get('btn-away-water')?.onPress();
    expect(on.onEat).toHaveBeenCalledOnce();
    expect(on.onWater).toHaveBeenCalledOnce();
    const locked = render({ futureLocked: true }).found;
    expect([locked.get('btn-away-eat')?.disabled, locked.get('btn-away-water')?.disabled]).toEqual([true, true]);
  });

  it('提示與失敗原因都看得到', () => {
    const { found } = render({ home: { ...idle, feedback: '飼料裝滿了 🐟' }, notice: '儲存失敗，請再試一次' });
    expect(found.get('away-feedback')?.children).toBe('飼料裝滿了 🐟');
    expect(found.get('home-notice')).toMatchObject({ message: '儲存失敗，請再試一次' });
  });

  it('提示字排在兩個碗上方，避開懸浮貓的起始位置（#395）', () => {
    const ids = [...render().found.keys()];
    expect(ids.indexOf('away-feedback')).toBeGreaterThan(ids.indexOf('overlay-away-text'));
    expect(ids.indexOf('away-feedback')).toBeLessThan(ids.indexOf('away-food_bowl'));
  });

  it('需要確認時可確認或取消；首頁開著的一般面板不帶過來', () => {
    const { found, on } = render({ home: { ...idle, bowlPanel: { bowl: 'food', confirm: 'fill' } } });
    found.get('btn-bowl-confirm')?.onPress();
    found.get('btn-bowl-close')?.onPress();
    expect(on.onBowlButton.mock.calls).toEqual([['confirm'], ['close']]);
    expect(render({ home: { ...idle, bowlPanel: { bowl: 'food', confirm: null } } }).found.has('bowl-panel')).toBe(false);
  });
});
