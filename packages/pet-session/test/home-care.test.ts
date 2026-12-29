/** #350：貓碗面板、提示文字與控制器流程（手機與網頁共用）。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import {
  SLEEPING_BLOCK_FEEDBACK,
  bowlA11yLabel,
  bowlMenu,
  isBowlEmpty,
  isLitterBoxAlert,
  litterBoxA11yLabel,
  careOutcome,
  bowlPanel,
  createHomeController,
  formatStreakLine,
  homeBowls,
  homeFeedbackText,
  litterBoxFeedback,
  litterBoxMenu,
  type BowlAction,
  type BowlFreshness,
  type HomeCareView,
  type HomePose,
  type InteractKind,
  type InteractOutcome,
  type LitterBoxLevel,
} from '../src/index';

const view = (freshness: BowlFreshness | null, patch: Partial<HomeCareView> = {}): HomeCareView => ({
  bowls: {
    food: { itemId: freshness === null ? null : 'free_basic_kibble', servings: freshness === null ? 0 : 2, fill: freshness === null ? 'empty' : 'half', freshness },
    water: { itemId: null, servings: 0, fill: 'empty', freshness: null },
  },
  traits: { appetite: null, thirst: null },
  streak: { days: 0, fed: false, watered: false, interacted: false },
  valuable: { food: false, water: false },
  doorLocked: true,
  litterBox: { level: 'clean', overdue: false },
  ...patch,
});

describe('點碗面板', () => {
  it('三種新鮮度的文字與圓點；空碗沒有倒掉', () => {
    expect(bowlPanel(view('fresh'), 'food', null)).toMatchObject({ title: '飼料・還很新鮮', detail: '剩 2／3 份' });
    expect(bowlPanel(view('stale'), 'food', null).title).toBe('飼料・不太新鮮了');
    expect(bowlPanel(view('spoiled'), 'food', null).title).toBe('飼料・該換新的了');
    expect(new Set((['fresh', 'stale', 'spoiled'] as const).map((f) => bowlPanel(view(f), 'food', null).dot)).size).toBe(3);
    expect(bowlPanel(view('fresh'), 'food', null).buttons.map((b) => b.id)).toEqual(['empty', 'close']);
    expect(bowlPanel(view(null), 'food', null)).toMatchObject({ title: '飼料碗', dot: null, buttons: [{ id: 'close' }] });
    expect(bowlPanel(view('fresh'), 'water', null).title).toBe('水碗');
  });

  it('食性揭露後才顯示', () => {
    expect(bowlPanel(view('fresh'), 'food', null).detail).not.toContain('食慾');
    const care = view('fresh', { traits: { appetite: 'low', thirst: 'high' } });
    expect(bowlPanel(care, 'food', null).detail).toContain('食慾：不愛吃');
    expect(bowlPanel(care, 'water', null).detail).toBe('喝水：很愛喝');
  });

  it('圖示選單：一行新鮮度、食性接在後面、不寫份數；空碗沒有倒掉（#395）', () => {
    const fresh = bowlMenu(view('fresh', { traits: { appetite: 'low', thirst: 'high' } }), 'food');
    expect(fresh.text).toBe('飼料・還很新鮮　食慾：不愛吃');
    expect(fresh.items).toEqual([
      { id: 'fill', icon: 'food', label: '換新補滿' },
      { id: 'empty', icon: 'pour_food', label: '倒掉' },
    ]);
    expect(bowlMenu(view('stale'), 'food').text).toBe('飼料・不太新鮮了');
    expect(bowlMenu(view('spoiled'), 'food').dot).toBe(bowlPanel(view('spoiled'), 'food', null).dot);
    expect(bowlMenu(view('fresh', { valuable: { food: true, water: false } }), 'food').text).toBe('背包食物・還很新鮮');
    expect(bowlMenu(view('fresh'), 'water')).toEqual({ dot: null, text: null, items: [{ id: 'fill', icon: 'water', label: '換新補滿' }] });
  });

  it('空碗要提示，報讀名稱也講明；有東西就不提示', () => {
    const care = view('spoiled');
    expect([isBowlEmpty(care, 'food'), isBowlEmpty(care, 'water')]).toEqual([false, true]);
    expect([bowlA11yLabel(care, 'food'), bowlA11yLabel(care, 'water')]).toEqual(['飼料碗', '水碗，空的']);
  });

  it('存量對應碗圖；沒有資料時為空碗', () => {
    expect(homeBowls(view('fresh'))).toEqual({ food_bowl: 'half', water_bowl: 'empty' });
    expect(homeBowls(null)).toEqual({ food_bowl: 'empty', water_bowl: 'empty' });
  });

  it('連續照顧進度列', () => {
    expect(formatStreakLine({ days: 2, fed: true, watered: false, interacted: true })).toBe(
      '連續照顧 2／3 天（滿 3 天 +60 積分）\n今天：餵食✓ 喝水－ 陪伴✓',
    );
  });
});

describe('聞一聞提示', () => {
  const home = { coreAnimIndex: 0, isSleeping: false, feedback: null, pose: { key: 'x', isSleeping: false, iconId: 'sweat' } as HomePose };
  it('碗裡壞了＝不想吃；沒壞＝傲嬌先嫌一下', () => {
    expect(homeFeedbackText(home, view('spoiled'))).toBe('聞一聞，不想吃 💦');
    expect(homeFeedbackText(home, view('fresh'))).toBe('聞一聞… 💦');
    expect(homeFeedbackText({ ...home, pose: undefined }, view('spoiled'))).toBeNull();
    expect(homeFeedbackText({ ...home, feedback: '水裝滿了 💧' }, view('spoiled'))).toBe('水裝滿了 💧');
  });
});

describe('貓砂盆（#416）', () => {
  it.each<[LitterBoxLevel, boolean, string]>([
    ['clean', false, '貓砂盆'],
    ['pee', false, '貓砂盆，有尿尿'],
    ['poop', false, '貓砂盆，有便便'],
    ['both', false, '貓砂盆，有尿尿和便便'],
    ['both', true, '貓砂盆，有尿尿和便便，該清了'],
  ])('%s（過久 %s）：乾淨時一行狀態，髒了只有清理；報讀名稱講明內容', (level, overdue, a11y) => {
    const care = view('fresh', { litterBox: { level, overdue } });
    expect(litterBoxMenu(care)).toEqual(level === 'clean' ? { text: '貓砂盆很乾淨', cleanLabel: null } : { text: null, cleanLabel: '清理' });
    expect(isLitterBoxAlert(care)).toBe(level !== 'clean' && !overdue);
    expect(litterBoxA11yLabel(care)).toBe(a11y);
  });

  it('清理結果由 Game Core 事件決定；不是清理時沒有提示', () => {
    const outcome = (events: unknown[]) => careOutcome({ events } as unknown as Parameters<typeof careOutcome>[0]);
    const cleaned = outcome([{ type: 'LitterBoxCleaned', timestamp: 0, pee: 1, poop: 0 }]);
    const already = outcome([{ type: 'CommandRejected', timestamp: 0, reason: 'LITTER_BOX_ALREADY_CLEAN' }]);
    expect([cleaned.litterBox, already.litterBox]).toEqual(['cleaned', 'already_clean']);
    expect([litterBoxFeedback(cleaned), litterBoxFeedback(already)]).toEqual(['貓砂盆清乾淨了', '貓砂盆很乾淨']);
    expect(litterBoxFeedback(outcome([]))).toBeNull();
  });
});

describe('控制器', () => {
  function setup(confirmFor: readonly BowlAction[] = [], outcome: InteractOutcome = { ok: true, hiss: false, care: { bowl: 'filled', reward: 0 } }) {
    const calls: InteractKind[] = [];
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      interact: async (k) => (calls.push(k), outcome),
      needsBowlConfirm: (_b, a) => confirmFor.includes(a),
      setTimer: () => 1,
      clearTimer: () => undefined,
      onChange: () => undefined,
    });
    return { c, calls };
  }

  it('點碗開關面板；倒掉免費飼料不必確認', async () => {
    const { c, calls } = setup([], { ok: true, hiss: false, care: { bowl: 'emptied', reward: 0 } });
    c.tapBowl('food');
    expect(c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: null });
    c.tapBowl('water');
    expect(c.getState().bowlPanel).toEqual({ bowl: 'water', confirm: null });
    c.tapBowl('water');
    expect(c.getState().bowlPanel).toBeUndefined();
    c.tapBowl('food');
    await c.pressBowl('empty');
    expect(calls).toEqual(['empty_food']);
    expect(c.getState()).toMatchObject({ bowlPanel: undefined, feedback: '飼料倒掉了' });
  });

  const CLEANED: InteractOutcome = { ok: true, hiss: false, care: { bowl: null, reward: 0, litterBox: 'cleaned' } };

  it('點貓砂盆開關選單，與貓碗面板互斥；關閉不清理（#416）', async () => {
    const { c, calls } = setup([], CLEANED);
    c.tapBowl('food');
    c.tapLitterBox();
    expect(c.getState()).toMatchObject({ litterBoxOpen: true, bowlPanel: undefined });
    c.tapBowl('water');
    expect(c.getState().litterBoxOpen).toBeUndefined();
    expect(c.getState().bowlPanel).toEqual({ bowl: 'water', confirm: null });
    c.tapLitterBox();
    c.tapLitterBox();
    expect(c.getState().litterBoxOpen).toBeUndefined();
    c.tapLitterBox();
    await c.pressLitterBox('close');
    expect(c.getState().litterBoxOpen).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it('清理：連按只送一次；睡覺中可清理且不叫醒貓（#416）', async () => {
    const { c, calls } = setup([], CLEANED);
    c.setVisible(true);
    await c.sleep();
    c.tapLitterBox();
    await Promise.all([c.pressLitterBox('clean'), c.pressLitterBox('clean')]);
    expect(calls).toEqual(['clean_litter_box']);
    expect(c.getState()).toMatchObject({ isSleeping: true, feedback: '貓砂盆清乾淨了', litterBoxOpen: undefined });
  });

  it('選單換新補滿：免費飼料直接換；背包食物先確認（#395）', async () => {
    const free = setup();
    free.c.tapBowl('water');
    await free.c.pressBowl('fill');
    expect(free.calls).toEqual(['water']);
    expect(free.c.getState()).toMatchObject({ bowlPanel: undefined, feedback: '水裝滿了 💧' });
    const bag = setup(['fill']);
    bag.c.tapBowl('food');
    await bag.c.pressBowl('fill');
    expect(bag.calls).toEqual([]);
    expect(bag.c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: 'fill' });
    await bag.c.pressBowl('confirm');
    expect(bag.calls).toEqual(['eat']);
  });

  it('會倒掉還能吃的背包食物：先確認，先不要就不動作', async () => {
    const { c, calls } = setup(['empty', 'fill']);
    c.tapBowl('food');
    await c.pressBowl('empty');
    expect(c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: 'empty' });
    await c.pressBowl('close');
    expect(calls).toEqual([]);
    await c.eat();
    expect(c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: 'fill' });
    await c.pressBowl('confirm');
    expect(calls).toEqual(['eat']);
  });

  it('先睡覺再放養：餵食、喝水不被擋，需確認時照樣能確認或取消；回首頁後照舊擋下（#382）', async () => {
    const { c, calls } = setup(['fill']);
    c.setVisible(true);
    await c.sleep();
    await c.eat();
    expect(calls).toEqual([]);
    expect(c.getState()).toMatchObject({ isSleeping: true, feedback: SLEEPING_BLOCK_FEEDBACK });
    c.setVisible(false);
    await c.eat();
    expect(c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: 'fill' });
    await c.pressBowl('close');
    expect(calls).toEqual([]);
    expect(c.getState().bowlPanel).toBeUndefined();
    await c.water();
    await c.pressBowl('confirm');
    expect(calls).toEqual(['water']);
    expect(c.getState().feedback).toBe('水裝滿了 💧');
    c.setVisible(true);
    await c.water();
    expect(calls).toEqual(['water']);
  });

  it('同一次動作拿到連續照顧獎勵：提示獎勵，不被放碗文字蓋掉；滿碗也一樣', async () => {
    for (const bowl of ['filled', 'full'] as const) {
      const { c } = setup([], { ok: true, hiss: false, care: { bowl, reward: 60 } });
      await c.water();
      expect(c.getState().feedback).toBe('連續照顧 3 天，得到 60 積分 🎉');
    }
  });
});
