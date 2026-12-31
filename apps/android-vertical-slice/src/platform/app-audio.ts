/** App 的聲音接線（D-HL-23）：原生播放器接到共用的聲音控制器；何時播、兩個開關與記憶都在共用層。 */
import { createAudioController, type AsyncKeyValueStorage, type AudioController, type TickerAppState } from '@shinuan/pet-session';
import { roamingSfx } from '../overlay/roaming-sfx';
import { createAudioPlayers, type AudioPlayers } from './audio-players';
import { readNow } from './local-night';

export interface AppAudio {
  readonly audio: AudioController;
  /** 開始跟著前景、日夜與音訊焦點播放；回傳停止函式。 */
  start(): () => void;
}

export function createAppAudio(
  deps: { readonly kv: AsyncKeyValueStorage; readonly appState: TickerAppState; readonly log: (message: string) => void },
  players: AudioPlayers = createAudioPlayers(),
): AppAudio {
  const audio = createAudioController({
    bgm: players.bgm,
    sfx: players.sfx,
    kv: deps.kv,
    appState: deps.appState,
    readNow,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    log: deps.log,
  });
  return {
    audio,
    start: () => {
      roamingSfx.connect((cue) => audio.playCat(cue, true));
      const offs = [players.onInterrupted(audio.setInterrupted), players.onOtherMusic(audio.setOtherMusic)];
      const stop = audio.start();
      return () => {
        stop();
        for (const off of offs) off();
      };
    },
  };
}
