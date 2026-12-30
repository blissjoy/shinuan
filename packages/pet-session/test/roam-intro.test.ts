/** 第一次放養的說明（PRD §8.D.2）：泡泡、說明卡、權限說明與出門時機。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import { ROAM_BUBBLE_TEXT, ROAM_INTRO_STORAGE_KEY, createRoamIntro, type RoamIntroState } from '../src';

function setup(saved: string | null = null, opts: { can?: boolean; failRead?: boolean; failWrite?: boolean } = {}) {
  const env = { saved, can: opts.can ?? true, state: { bubble: false, step: null } as RoamIntroState };
  const start = vi.fn();
  const openSettings = vi.fn();
  const log = vi.fn();
  const canRoam = vi.fn(async () => env.can);
  const intro = createRoamIntro({
    kv: {
      getItem: async (key) => {
        if (opts.failRead) throw new Error('read');
        return key === ROAM_INTRO_STORAGE_KEY ? env.saved : null;
      },
      setItem: async (_key, value) => {
        if (opts.failWrite) throw new Error('write');
        env.saved = value;
      },
      removeItem: async () => {},
    },
    canRoam, start, openSettings, log,
    onChange: (state) => { env.state = state; },
  });
  return { env, intro, start, openSettings, log, canRoam };
}
const settle = async (): Promise<void> => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

describe('第一次放養的說明', () => {
  it('從未放養過才有泡泡；點過後不再出現，重開也一樣', async () => {
    expect(ROAM_BUBBLE_TEXT).toBe('讓牠去手機桌面玩');
    const first = setup();
    await settle();
    expect(first.env.state).toEqual({ bubble: true, step: null });
    await first.intro.press();
    expect(first.env.state).toEqual({ bubble: false, step: 'ASK' });
    const again = setup(first.env.saved);
    await settle();
    expect(again.env.state.bubble).toBe(false);
  });

  it('先說明再出門：按「好」且有權限就放養', async () => {
    const { env, intro, start } = setup();
    await intro.press();
    expect(start).not.toHaveBeenCalled();
    await intro.accept();
    expect(start).toHaveBeenCalledOnce();
    expect(env.state.step).toBeNull();
  });

  it('「先不要」不放養；下次按圖示仍先說明', async () => {
    const { env, intro, start } = setup();
    await intro.press();
    intro.cancel();
    expect(env.state).toEqual({ bubble: false, step: null });
    await intro.press();
    expect(env.state.step).toBe('ASK');
    expect(start).not.toHaveBeenCalled();
  });

  it('缺權限時說明用途、前往設定，同意後回到遊戲即出門，且只出門一次', async () => {
    const { env, intro, start, openSettings } = setup(null, { can: false });
    await intro.press();
    await intro.accept();
    expect(env.state.step).toBe('PERMISSION');
    expect(openSettings).not.toHaveBeenCalled();
    await intro.accept();
    expect(openSettings).toHaveBeenCalledOnce();
    env.can = true;
    await intro.resumed();
    await intro.resumed();
    expect(start).toHaveBeenCalledOnce();
  });

  it('從設定回來仍未同意就留在家；沒去設定時回到前景不會出門', async () => {
    const { env, intro, start } = setup(null, { can: false });
    await intro.press();
    await intro.accept();
    await intro.accept();
    await intro.resumed();
    expect(env.state.step).toBeNull();
    env.can = true;
    await intro.resumed();
    expect(start).not.toHaveBeenCalled();
  });

  it('放養過就直接出門；權限被收回時只說明權限', async () => {
    const { env, intro, start } = setup('roamed');
    await intro.press();
    expect(start).toHaveBeenCalledOnce();
    env.can = false;
    await intro.press();
    expect(env.state).toEqual({ bubble: false, step: 'PERMISSION' });
  });

  it('貓已經在桌面就算放養過，讀取結果較晚到也不蓋掉', async () => {
    const { env, intro } = setup();
    await intro.wentOut();
    expect(env.state).toEqual({ bubble: false, step: null });
    expect(env.saved).toBe('roamed');
  });

  it('查詢權限途中取消就不出門；查詢失敗視為沒有權限', async () => {
    const { env, intro, start, canRoam } = setup();
    await intro.press();
    const pending = intro.accept();
    intro.cancel();
    await pending;
    expect(start).not.toHaveBeenCalled();
    await intro.press();
    canRoam.mockRejectedValueOnce(new Error('native'));
    await intro.accept();
    expect(env.state.step).toBe('PERMISSION');
  });

  it('讀不到紀錄時不打擾、可直接放養；寫不進去時本次仍有效，兩者都留紀錄', async () => {
    const unread = setup(null, { failRead: true });
    await unread.intro.press();
    expect(unread.env.state.bubble).toBe(false);
    expect(unread.start).toHaveBeenCalledOnce();
    expect(unread.log).toHaveBeenCalledOnce();
    const unsaved = setup(null, { failWrite: true });
    await unsaved.intro.press();
    expect(unsaved.env.state).toEqual({ bubble: false, step: 'ASK' });
    expect(unsaved.log).toHaveBeenCalledOnce();
  });
});
