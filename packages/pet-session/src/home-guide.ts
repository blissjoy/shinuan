/** 新手引導（PRD §8.D.2）：步驟、文案，以及「是否已看過」。已看過是裝置設定，不進遊戲存檔。 */
import type { AsyncKeyValueStorage } from './adopted-save';
import type { HomeIconId } from './home-toolbar';

export const HOME_GUIDE_SEEN_STORAGE_KEY = 'shinuan.vslice.homeGuideSeen.v1';

/** `title` 也是齒輪選單的入口名稱。 */
export const HOME_GUIDE_LABELS = Object.freeze({ title: '新手引導', skip: '跳過', next: '下一步', done: '知道了' });

export type HomeGuideStepId = 'food' | 'water' | 'pet' | 'yarn' | 'scoop' | 'roam' | 'door';
export interface HomeGuideStep {
  readonly id: HomeGuideStepId;
  /** 摸摸沒有對應圖示。 */
  readonly icon: HomeIconId | null;
  readonly title: string;
  readonly text: string;
}

const STEPS: readonly HomeGuideStep[] = [
  { id: 'food', icon: 'food', title: '餵食', text: '點下方的飼料碗，再點飼料就能補滿。牠餓了會自己走過去吃。' },
  { id: 'water', icon: 'water', title: '喝水', text: '點下方的水碗，再點倒水就能補滿。牠渴了會自己去喝。' },
  { id: 'pet', icon: null, title: '摸摸', text: '輕輕點牠，就能摸摸牠。' },
  { id: 'yarn', icon: 'yarn', title: '玩球', text: '點房間裡的毛線球，可以找牠一起玩。點下方的玩具，還能換成逗貓棒。' },
  { id: 'scoop', icon: 'scoop', title: '貓砂鏟', text: '貓砂盆髒了就點它，再點這支貓砂鏟，就能清乾淨。' },
  { id: 'roam', icon: 'door', title: '放養', text: '點下方的小門，可以讓牠去你的手機桌面玩。想牠了，再點同一個位置的小房子叫牠回家。' },
  { id: 'door', icon: 'door', title: '貓門', text: '點房間裡的貓門可以上鎖或打開。打開後牠偶爾會自己出門；上鎖後牠不會自己出門，但在外面時還是能回家吃喝。' },
];

/** 網頁沒有放養與貓門，略過這兩步。 */
export function homeGuideSteps({ roam }: { readonly roam: boolean }): readonly HomeGuideStep[] {
  return roam ? STEPS : STEPS.filter((s) => s.id !== 'roam' && s.id !== 'door');
}

export interface HomeGuideSeen {
  /** 第一次命名完成時呼叫：還沒看過就記為已看過並回 true，之後一律回 false。 */
  claimFirst(): Promise<boolean>;
  /** 既有玩家：不再自動出現。 */
  markSeen(): Promise<void>;
}

/** 讀寫失敗只留紀錄，不影響遊戲；讀不到時當作看過，避免打擾既有玩家。 */
export function createHomeGuideSeen({ kv, log }: { readonly kv: AsyncKeyValueStorage; readonly log: (message: string) => void }): HomeGuideSeen {
  const markSeen = async (): Promise<void> => {
    try {
      await kv.setItem(HOME_GUIDE_SEEN_STORAGE_KEY, '1');
    } catch (e) {
      log(`home guide write failed: ${String(e)}`);
    }
  };
  return {
    markSeen,
    async claimFirst() {
      try {
        if ((await kv.getItem(HOME_GUIDE_SEEN_STORAGE_KEY)) !== null) return false;
      } catch (e) {
        log(`home guide read failed: ${String(e)}`);
        return false;
      }
      await markSeen();
      return true;
    },
  };
}
