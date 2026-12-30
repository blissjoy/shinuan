/** 第一次放養的說明（PRD §8.D.2，僅手機）：小泡泡、說明卡與權限說明。紀錄是裝置設定，不進遊戲存檔。 */
import type { AsyncKeyValueStorage } from './adopted-save';

export const ROAM_INTRO_STORAGE_KEY = 'shinuan.vslice.roamIntro.v1';

export const ROAM_BUBBLE_TEXT = '讓牠去手機桌面玩';
export interface RoamCard {
  readonly title: string;
  readonly text: string;
  readonly ok: string;
  readonly later: string;
}
export const ROAM_CARDS: Readonly<Record<'ASK' | 'PERMISSION', RoamCard>> = Object.freeze({
  ASK: {
    title: ROAM_BUBBLE_TEXT,
    text: '牠會到你的手機桌面散步，你用其他 App 時也看得到牠。想牠了，回來點同一個位置的小房子，就能叫牠回家。',
    ok: '好',
    later: '先不要',
  },
  PERMISSION: {
    title: '還差一個權限',
    text: '要讓牠出現在手機桌面，需要開啟「顯示在其他應用程式上層」。到系統設定開啟後，回到遊戲牠就會出門。',
    ok: '前往系統設定',
    later: '先不要',
  },
});

export interface RoamIntroState {
  /** 還沒點過、也從未放養過；何時適合顯示由畫面決定。 */
  readonly bubble: boolean;
  /** ASK＝說明卡；PERMISSION＝權限說明；SETTINGS＝已前往系統設定，等玩家回來。 */
  readonly step: 'ASK' | 'PERMISSION' | 'SETTINGS' | null;
}
export const INITIAL_ROAM_INTRO: RoamIntroState = Object.freeze({ bubble: false, step: null });

export interface RoamIntro {
  /** 按下放養圖示或泡泡：從未放養過先顯示說明卡，否則直接出門。 */
  press(): Promise<void>;
  /** 說明卡的「好」與權限說明的「前往系統設定」。 */
  accept(): Promise<void>;
  /** 先不要、重置或換貓。 */
  cancel(): void;
  /** App 回到前景：從系統設定回來且已授權就出門，否則留在家。 */
  resumed(): Promise<void>;
  /** 貓已經在桌面（不論由誰放養）。 */
  wentOut(): Promise<void>;
}

export interface RoamIntroDeps {
  readonly kv: AsyncKeyValueStorage;
  readonly canRoam: () => Promise<boolean>;
  readonly openSettings: () => void;
  readonly start: () => void;
  readonly onChange: (state: RoamIntroState) => void;
  readonly log: (message: string) => void;
}

export function createRoamIntro(deps: RoamIntroDeps): RoamIntro {
  let seen: 'none' | 'tapped' | 'roamed' = 'roamed';
  let state = INITIAL_ROAM_INTRO;
  const set = (step: RoamIntroState['step']): void => {
    state = { bubble: seen === 'none', step };
    deps.onChange(state);
  };
  /** 讀不到時當作放養過，不打擾玩家。 */
  const loaded = deps.kv.getItem(ROAM_INTRO_STORAGE_KEY).then(
    (saved) => {
      seen = saved === null ? 'none' : saved === 'tapped' ? 'tapped' : 'roamed';
      set(state.step);
    },
    (e: unknown) => deps.log(`roam intro read failed: ${String(e)}`),
  );
  /** 寫入失敗只留紀錄，本次執行仍有效。 */
  const mark = async (next: 'tapped' | 'roamed'): Promise<void> => {
    seen = next;
    try {
      await deps.kv.setItem(ROAM_INTRO_STORAGE_KEY, next);
    } catch (e) {
      deps.log(`roam intro write failed: ${String(e)}`);
    }
  };
  /** 有權限就出門；沒有（或查不到）則改成 `otherwise`。等待途中已取消就什麼都不做。 */
  const leave = async (otherwise: 'PERMISSION' | null): Promise<void> => {
    const from = state;
    const can = await deps.canRoam().catch(() => false);
    if (state !== from) return;
    set(can ? null : otherwise);
    if (can) deps.start();
  };

  return {
    async press() {
      await loaded;
      if (seen === 'roamed') return leave('PERMISSION');
      const first = seen === 'none' ? mark('tapped') : undefined;
      set('ASK');
      await first;
    },
    async accept() {
      if (state.step === 'ASK') return leave('PERMISSION');
      if (state.step !== 'PERMISSION') return;
      set('SETTINGS');
      deps.openSettings();
    },
    cancel: () => set(null),
    async resumed() {
      if (state.step === 'SETTINGS') await leave(null);
    },
    async wentOut() {
      await loaded;
      if (seen === 'roamed' && state.step === null) return;
      const saved = mark('roamed');
      set(null);
      await saved;
    },
  };
}
