/** 網頁的聲音接線（D-HL-23）：音檔直接取自 `assets/audio/`，缺檔只記錄。 */
import { createAudioController, type AsyncKeyValueStorage, type AudioController } from '@shinuan/pet-session';
import { createWebBgmPlayer, createWebSfxPlayer, type AudioUrls } from './audio-player';
import { readNow } from './local-night';
import { createPageAppState } from './page-app-state';

const FILES = import.meta.glob<string>('../../../../assets/audio/*.{ogg,wav}', { eager: true, query: '?url', import: 'default' });
const URLS: AudioUrls = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]));

export function createWebAudio(kv: AsyncKeyValueStorage, log: (message: string) => void): AudioController {
  // 播放失敗會在每次點擊時重試，同樣的訊息只記一次。
  const logged = new Set<string>();
  return createAudioController({
    bgm: createWebBgmPlayer(URLS, () => new Audio()),
    sfx: createWebSfxPlayer(URLS, () => new Audio()),
    kv,
    appState: createPageAppState(document, window),
    readNow,
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (h) => window.clearTimeout(h as number),
    needsGesture: true,
    log: (message) => {
      if (logged.has(message)) return;
      logged.add(message);
      log(message);
    },
  });
}
