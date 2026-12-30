/** #350：貓碗面板、提示文字與控制器流程（手機與網頁共用）。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import {
  SLEEPING_BLOCK_FEEDBACK,
  bowlA11yLabel,
  bowlMenu,
  SCOOP_SWING_MS,
  isBowlEmpty,
  homeAlerts,
  shownLitterBox,
  litterBoxA11yLabel,
  careOutcome,
  bowlPanel,
  createHomeController,
  formatStreakLine,
  formatTraitLine,
  homeBowls,
  homeFeedbackText,
  litterBoxFeedback,
  namingPersonalityText,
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
  revealed: [],
  quirks: [],
  streak: { days: 0, fed: false, watered: false, interacted: false },
  valuable: { food: false, water: false },
  doorLocked: true,
  litterBox: { level: 'clean', overdue: false },
  ...patch,
});

describe('點碗面板', () => {
  it('確認面板：三種新鮮度的文字與圓點，兩種操作的按鈕', () => {
    const levels = ['fresh', 'stale', 'spoiled'] as const;
    expect(levels.map((f) => bowlPanel(view(f), 'food', 'empty').title)).toEqual(['飼料・還很新鮮', '飼料・不太新鮮了', '飼料・該換新的了']);
    expect(new Set(levels.map((f) => bowlPanel(view(f), 'food', 'empty').dot)).size).toBe(3);
    const labels = (action: BowlAction) => bowlPanel(view('fresh'), 'food', action).buttons.map((b) => b.label);
    expect([labels('empty'), labels('fill')]).toEqual([['確定倒掉', '先不要'], ['換成免費的', '先不要']]);
  });

  it('狀態面板：未知的特徵是「？？？」，知道的個性寫在前面', () => {
    expect(formatTraitLine(view('fresh', { revealed: ['laziness'] }))).toBe('個性：慵懶・？？？・？？？・？？？\n食慾：？？？　喝水：？？？　體質：？？？');
    const all = view('fresh', {
      traits: { appetite: 'low', thirst: 'high' },
      revealed: ['affection', 'curiosity', 'laziness', 'tsundere', 'appetite', 'thirst', 'easy_gain'],
      quirks: ['sun_bather'],
    });
    expect(formatTraitLine(all)).toBe('個性：黏人・好奇・慵懶・傲嬌\n食慾：不愛吃　喝水：很愛喝　體質：容易胖\n小怪癖：曬太陽愛好者');
  });

  it('命名畫面只顯示最高的一項；同分依黏人、好奇、慵懶、傲嬌', () => {
    expect(namingPersonalityText({ affection: 10, laziness: 90, tsundere: 70, curiosity: 20 })).toBe('慵懶・？？？・？？？・？？？');
    expect(namingPersonalityText({ affection: 50, laziness: 50, tsundere: 50, curiosity: 50 })).toBe('黏人・？？？・？？？・？？？');
  });

  it('圖示選單：新鮮度只給螢幕報讀；空碗只有補滿（#395、#416）', () => {
    expect(bowlMenu(view('stale'), 'food')).toEqual({
      label: '飼料・不太新鮮了',
      items: [
        { id: 'fill', icon: 'food', label: '補滿' },
        { id: 'empty', icon: 'pour_food', label: '倒掉換新' },
      ],
    });
    expect(bowlMenu(view('fresh', { valuable: { food: true, water: false } }), 'food').label).toBe('背包食物・還很新鮮');
    expect(bowlMenu(view('fresh'), 'water')).toEqual({ label: '水碗', items: [{ id: 'fill', icon: 'water', label: '補滿' }] });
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
  ])('%s（過久 %s）：驚嘆號與報讀名稱', (level, overdue, a11y) => {
    const care = view('fresh', { litterBox: { level, overdue } });
    const home = { coreAnimIndex: 0, isSleeping: false, feedback: null };
    expect(homeAlerts(care, home).litterBox).toBe(level === 'clean' ? null : overdue ? 'overdue' : 'alert');
    expect(homeAlerts(care, { ...home, litterBoxOpen: true }).litterBox).toBeNull(); // 選單開著時收起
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

  it('點碗開關面板；倒掉後直接補滿，免費飼料不必確認', async () => {
    const { c, calls } = setup();
    c.tapBowl('food');
    expect(c.getState().bowlPanel).toEqual({ bowl: 'food', confirm: null });
    c.tapBowl('water');
    expect(c.getState().bowlPanel).toEqual({ bowl: 'water', confirm: null });
    c.tapBowl('water');
    expect(c.getState().bowlPanel).toBeUndefined();
    c.tapBowl('food');
    await c.pressBowl('empty');
    expect(calls).toEqual(['empty_food', 'eat']);
    expect(c.getState()).toMatchObject({ bowlPanel: undefined, feedback: '飼料裝滿了 🐟' });
    c.tapBowl('water');
    await c.pressBowl('empty');
    expect(calls.slice(2)).toEqual(['empty_water', 'water']);
  });

  it('倒掉失敗就不補；玩家按了睡覺時不倒也不補（#416）', async () => {
    const failed = setup([], { ok: false, message: 'x' });
    failed.c.tapBowl('food');
    await failed.c.pressBowl('empty');
    expect(failed.calls).toEqual(['empty_food']);
    const asleep = setup();
    asleep.c.setVisible(true);
    await asleep.c.sleep();
    asleep.c.tapBowl('food');
    await asleep.c.pressBowl('empty');
    expect(asleep.calls).toEqual([]);
    expect(asleep.c.getState().feedback).toBe(SLEEPING_BLOCK_FEEDBACK);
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

  describe('清理時貓砂鏟先擺動一輪', () => {
    const DIRTY = { level: 'both', overdue: true } as const;
    function scoopSetup(options: { outcome?: InteractOutcome; reduced?: boolean } = {}) {
      const timers = new Map<number, { fn: () => void; ms: number }>();
      let id = 0;
      const calls: InteractKind[] = [];
      const c = createHomeController({
        apply: async () => undefined,
        setSleeping: async () => undefined,
        interact: async (k) => (calls.push(k), options.outcome ?? CLEANED),
        litterBox: () => DIRTY,
        reducedMotion: () => options.reduced === true,
        setTimer: (fn, ms) => (timers.set(++id, { fn, ms }), id),
        clearTimer: (h) => void timers.delete(h as number),
        onChange: () => undefined,
      });
      const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
      const scoopTimer = () => [...timers.values()].find(({ ms }) => ms === SCOOP_SWING_MS);
      c.setVisible(true);
      c.tapLitterBox();
      return { c, calls, flush, scoopTimer };
    }

    it('立即結算一次；擺完前畫面維持髒的，擺完才換圖、收選單與提示', async () => {
      const { c, calls, flush, scoopTimer } = scoopSetup();
      const pressed = c.pressLitterBox('clean');
      await flush();
      await c.pressLitterBox('clean');
      c.tapLitterBox();
      expect(calls).toEqual(['clean_litter_box']);
      expect(c.getState()).toMatchObject({ litterBoxOpen: true, scooping: DIRTY, feedback: null });
      expect(shownLitterBox({ litterBox: { level: 'clean', overdue: false } } as HomeCareView, c.getState())).toEqual(DIRTY);
      scoopTimer()!.fn();
      await pressed;
      expect(c.getState()).toMatchObject({ litterBoxOpen: undefined, scooping: undefined, feedback: '貓砂盆清乾淨了' });
    });

    it('減少動態時不擺；沒清成、關掉選單或離開畫面時立刻結束', async () => {
      const reduced = scoopSetup({ reduced: true });
      await reduced.c.pressLitterBox('clean');
      expect(reduced.c.getState()).toMatchObject({ litterBoxOpen: undefined, feedback: '貓砂盆清乾淨了' });
      const failed = scoopSetup({ outcome: { ok: false, message: 'x' } });
      await failed.c.pressLitterBox('clean');
      expect(failed.c.getState()).toMatchObject({ litterBoxOpen: undefined, scooping: undefined, feedback: 'x' });
      for (const end of ['close', 'hide'] as const) {
        const { c, flush, scoopTimer } = scoopSetup();
        const pressed = c.pressLitterBox('clean');
        await flush();
        if (end === 'close') await c.pressLitterBox('close');
        else c.setVisible(false);
        await pressed;
        expect(c.getState()).toMatchObject({ litterBoxOpen: undefined, scooping: undefined });
        expect(scoopTimer()).toBeUndefined();
      }
    });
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
    c.tapBowl('food');
    await c.pressBowl('empty');
    await c.pressBowl('confirm');
    expect(calls).toEqual(['eat', 'empty_food', 'eat']);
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
