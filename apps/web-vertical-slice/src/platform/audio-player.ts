/**
 * 網頁的配樂與音效播放器（聲音單音 B）：瀏覽器內建的音訊元素。播哪首、何時暫停與音量都由共用層決定。
 * 不直接用 DOM 型別，元素與事件來源由呼叫端提供。
 */
import { AUDIO_FILES, type AudioController, type BgmPlayer, type BgmTrackId, type SfxId, type SfxPlayer } from '@shinuan/pet-session';

export interface AudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  currentTime: number;
  readonly error: unknown;
  play(): Promise<void>;
  pause(): void;
}

/** 檔名 → 網址；沒入庫的檔案不在裡面。 */
export type AudioUrls = Readonly<Record<string, string | undefined>>;

function urlOf(urls: AudioUrls, id: BgmTrackId | SfxId): string {
  const url = urls[AUDIO_FILES[id]];
  if (url === undefined) throw new Error(`沒有音檔 ${AUDIO_FILES[id]}`);
  return url;
}

export function createWebBgmPlayer(urls: AudioUrls, createElement: () => AudioElementLike): BgmPlayer {
  let element: AudioElementLike | null = null;
  let current: BgmTrackId | null = null;
  let volume = 0;
  return {
    play: async (track) => {
      // 缺檔時也要停掉前一首。
      if (track !== current) element?.pause();
      const url = urlOf(urls, track);
      if (element === null) {
        element = createElement();
        element.loop = true;
      }
      // 換 src 會從頭播；同一首只在載入失敗過時重新載入。
      if (track !== current || element.error !== null) element.src = url;
      current = track;
      element.volume = volume;
      await element.play();
    },
    setVolume: (value) => {
      volume = value;
      if (element !== null) element.volume = value;
    },
    pause: () => element?.pause(),
  };
}

export function createWebSfxPlayer(urls: AudioUrls, createElement: () => AudioElementLike): SfxPlayer {
  const elements = new Map<SfxId, AudioElementLike>();
  let active: AudioElementLike | null = null;
  return {
    play: async (id, volume) => {
      const url = urlOf(urls, id);
      let element = elements.get(id);
      if (element === undefined) {
        element = createElement();
        elements.set(id, element);
        element.src = url;
      } else if (element.error !== null) element.src = url;
      else element.currentTime = 0;
      element.volume = volume;
      active = element;
      await element.play();
    },
    stop: () => active?.pause(),
  };
}

interface GestureSource {
  addEventListener(type: string, fn: () => void, capture: boolean): void;
  removeEventListener(type: string, fn: () => void, capture: boolean): void;
}

/** 滑鼠在按下時、觸控在放開時才算使用者操作，兩個都聽。 */
const GESTURES = ['pointerdown', 'pointerup', 'keydown'] as const;

/** 開始播放控制並把使用者的點擊交給共用層；回傳停止函式。 */
export function startWebAudio(audio: AudioController, doc: GestureSource, activated: () => boolean): () => void {
  const stop = audio.start();
  const onGesture = (): void => {
    if (activated()) audio.unlock();
  };
  for (const type of GESTURES) doc.addEventListener(type, onGesture, true);
  return () => {
    for (const type of GESTURES) doc.removeEventListener(type, onGesture, true);
    stop();
  };
}
