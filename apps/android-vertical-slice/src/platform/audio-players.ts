/**
 * 背景音樂、道具音效與貓叫的手機播放器（聲音單 D-HL-23）：把共用層的 `BgmPlayer`、`SfxPlayer` 接到原生 `ShinuanAudio`（AudioModule.kt）。
 * 本檔可在 Node 載入：`react-native` 只在預設綁定被呼叫時才延遲 require。
 */
import { AUDIO_FILES, type BgmPlayer, type SfxPlayer } from '@shinuan/pet-session';

export const AUDIO_MODULE_NAME = 'ShinuanAudio';
/** 音訊焦點改變 `{ lost: boolean }`，或別的 App 開始／停止播音樂 `{ otherMusic: boolean }`。 */
export const AUDIO_FOCUS_EVENT = 'ShinuanAudioFocus';

/** 與 AudioModule.kt 的 @ReactMethod 一一對應。 */
export interface NativeAudio {
  /** 開始播、被暫停或被取代時完成；載入、解碼失敗或拿不到音訊焦點時失敗。 */
  playBgm(file: string): Promise<void>;
  setBgmVolume(volume: number): void;
  pauseBgm(): void;
  preloadSfx(files: readonly string[]): void;
  playSfx(file: string, volume: number): Promise<void>;
  stopSfx(): void;
}

export interface AudioPlayers {
  readonly bgm: BgmPlayer;
  readonly sfx: SfxPlayer;
  /** 失去（true）或取回（false）音訊焦點，接到 `AudioController.setInterrupted`；回傳取消訂閱。 */
  readonly onInterrupted: (listener: (lost: boolean) => void) => () => void;
  /** 別的 App 正在播音樂（true）或已停止（false），接到 `AudioController.setOtherMusic`；回傳取消訂閱。 */
  readonly onOtherMusic: (listener: (playing: boolean) => void) => () => void;
}

export interface AudioPlayersDeps {
  /** 舊版 APK 沒有這個模組時為 null：播放會失敗並由共用層記錄，不影響遊戲。 */
  readonly native: NativeAudio | null;
  readonly subscribeFocus: (listener: (payload: unknown) => void) => () => void;
}

const SFX_FILES = Object.entries(AUDIO_FILES).filter(([id]) => id.startsWith('sfx_')).map(([, file]) => file);

export function createAudioPlayers(deps: AudioPlayersDeps = rnAudioDeps()): AudioPlayers {
  const { native } = deps;
  const missing = (): Promise<void> => Promise.reject(new Error(`${AUDIO_MODULE_NAME} native module is not linked`));
  const subscribe = (key: 'lost' | 'otherMusic') => (listener: (value: boolean) => void): (() => void) =>
    deps.subscribeFocus((payload) => {
      const value = (payload as Partial<Record<typeof key, unknown>> | null | undefined)?.[key];
      if (typeof value === 'boolean') listener(value);
    });
  // 先載入音效，第一次播放才不會慢半拍。
  native?.preloadSfx(SFX_FILES);
  return {
    bgm: {
      play: (track) => native?.playBgm(AUDIO_FILES[track]) ?? missing(),
      setVolume: (volume) => native?.setBgmVolume(volume),
      pause: () => native?.pauseBgm(),
    },
    sfx: {
      play: (id, volume) => native?.playSfx(AUDIO_FILES[id], volume) ?? missing(),
      stop: () => native?.stopSfx(),
    },
    onInterrupted: subscribe('lost'),
    onOtherMusic: subscribe('otherMusic'),
  };
}

function rnAudioDeps(): AudioPlayersDeps {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rn = require('react-native') as {
    NativeModules: Record<string, unknown>;
    DeviceEventEmitter: { addListener(name: string, cb: (payload: unknown) => void): { remove(): void } };
  };
  return {
    native: (rn.NativeModules[AUDIO_MODULE_NAME] as NativeAudio | undefined) ?? null,
    subscribeFocus: (listener) => {
      const sub = rn.DeviceEventEmitter.addListener(AUDIO_FOCUS_EVENT, listener);
      return () => sub.remove();
    },
  };
}
