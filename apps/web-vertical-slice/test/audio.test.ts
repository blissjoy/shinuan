/** 聲音單音 B：網頁播放器與點擊接線。用假元素，不需要音檔。 */
import { AUDIO_SETTINGS_KEY, createAudioController, type AudioController } from '@shinuan/pet-session';
import { describe, expect, it, vi } from 'vitest';
import { createWebBgmPlayer, createWebSfxPlayer, startWebAudio, type AudioElementLike } from '../src/platform/audio-player';

interface FakeElement extends AudioElementLike {
  error: unknown;
  playing: boolean;
  readonly sources: string[];
}

function fakes(): { readonly elements: FakeElement[]; readonly create: () => FakeElement } {
  const elements: FakeElement[] = [];
  return {
    elements,
    create: () => {
      let src = '';
      const sources: string[] = [];
      const element: FakeElement = {
        get src() {
          return src;
        },
        set src(value) {
          src = value;
          sources.push(value);
          element.currentTime = 0;
          element.error = null;
        },
        sources,
        loop: false,
        volume: 1,
        currentTime: 0,
        error: null,
        playing: false,
        play: async () => {
          element.playing = true;
        },
        pause: () => {
          element.playing = false;
        },
      };
      elements.push(element);
      return element;
    },
  };
}

const URLS = { 'bgm_home_warm_day__v01__r001.ogg': '/day.ogg', 'bgm_home_warm_night__v01__r001.ogg': '/night.ogg', 'sfx_pour_water__v01__r001.ogg': '/water.ogg', 'sfx_pour_kibble__v01__r001.ogg': '/kibble.ogg' };

describe('配樂播放器', () => {
  it('一個元素循環播放；同一首接著播，換首換來源', async () => {
    const { elements, create } = fakes();
    const player = createWebBgmPlayer(URLS, create);
    player.setVolume(0.2);
    await player.play('bgm_home_warm_day');
    const el = elements[0]!;
    expect([el.src, el.loop, el.volume, el.playing]).toEqual(['/day.ogg', true, 0.2, true]);
    el.currentTime = 12;
    player.pause();
    await player.play('bgm_home_warm_day');
    expect([el.currentTime, el.sources]).toEqual([12, ['/day.ogg']]);
    await player.play('bgm_home_warm_night');
    expect([elements.length, el.src, el.currentTime]).toEqual([1, '/night.ogg', 0]);
  });

  it('載入失敗過的曲子再播時重新載入', async () => {
    const { elements, create } = fakes();
    const player = createWebBgmPlayer(URLS, create);
    await player.play('bgm_home_warm_day');
    elements[0]!.error = {};
    await player.play('bgm_home_warm_day');
    expect(elements[0]!.sources).toEqual(['/day.ogg', '/day.ogg']);
  });

  it('缺檔回傳失敗，不建立元素；換到缺檔的曲子時停掉前一首', async () => {
    const { elements, create } = fakes();
    await expect(createWebBgmPlayer({}, create).play('bgm_home_warm_day')).rejects.toThrow('bgm_home_warm_day__v01__r001.ogg');
    expect(elements).toEqual([]);
    const player = createWebBgmPlayer({ 'bgm_home_warm_day__v01__r001.ogg': '/day.ogg' }, create);
    await player.play('bgm_home_warm_day');
    await expect(player.play('bgm_home_warm_night')).rejects.toThrow('bgm_home_warm_night__v01__r001.ogg');
    expect(elements[0]!.playing).toBe(false);
  });
});

describe('音效播放器', () => {
  it('每個音效沿用自己的元素並從頭播；停止只停正在播的', async () => {
    const { elements, create } = fakes();
    const player = createWebSfxPlayer(URLS, create);
    player.stop();
    await player.play('sfx_pour_water', 0.4);
    const water = elements[0]!;
    expect([water.src, water.volume, water.playing]).toEqual(['/water.ogg', 0.4, true]);
    water.currentTime = 3;
    player.stop();
    expect(water.playing).toBe(false);
    await player.play('sfx_pour_water', 0.4);
    expect([elements.length, water.currentTime]).toEqual([1, 0]);
    player.stop();
    await player.play('sfx_pour_kibble', 0.4);
    expect(elements.map((e) => e.playing)).toEqual([false, true]);
  });

  it('缺檔回傳失敗', async () => {
    await expect(createWebSfxPlayer({}, fakes().create).play('sfx_ball_toss', 0.4)).rejects.toThrow('sfx_ball_toss__v01__r001.ogg');
  });
});

describe('點擊接線', () => {
  const doc = () => {
    const listeners = new Map<string, () => void>();
    return {
      listeners,
      addEventListener: (type: string, fn: () => void) => void listeners.set(type, fn),
      removeEventListener: (type: string) => void listeners.delete(type),
    };
  };

  it('瀏覽器認定有使用者操作時才解除限制；停止後移除監聽', () => {
    const audio = { start: vi.fn(() => stop), unlock: vi.fn() } as unknown as AudioController;
    const stop = vi.fn();
    const target = doc();
    let activated = false;
    const dispose = startWebAudio(audio, target, () => activated);
    expect([...target.listeners.keys()]).toEqual(['pointerdown', 'pointerup', 'keydown']);
    target.listeners.get('pointerdown')!();
    expect(audio.unlock).not.toHaveBeenCalled();
    activated = true;
    target.listeners.get('pointerup')!();
    expect(audio.unlock).toHaveBeenCalledTimes(1);
    dispose();
    expect([target.listeners.size, stop.mock.calls.length]).toEqual([0, 1]);
  });

  it('接上共用層：點擊前不播；缺檔只記錄，開關照樣可存', async () => {
    const { elements, create } = fakes();
    const stored = new Map<string, string>();
    const logs: string[] = [];
    const audio = createAudioController({
      bgm: createWebBgmPlayer({}, create),
      sfx: createWebSfxPlayer(URLS, create),
      kv: { getItem: async (k) => stored.get(k) ?? null, setItem: async (k, v) => void stored.set(k, v), removeItem: async (k) => void stored.delete(k) },
      appState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
      readNow: () => ({ epochMs: Date.UTC(2026, 5, 1, 4), offsetMinutes: 480, timeZone: 'Asia/Taipei' }),
      setTimer: () => 0,
      clearTimer: () => undefined,
      needsGesture: true,
      log: (m) => logs.push(m),
    });
    const target = doc();
    const dispose = startWebAudio(audio, target, () => true);
    await vi.waitFor(() => {
      audio.playSfx('sfx_pour_water');
      expect(logs).toEqual([]);
    });
    expect(elements).toEqual([]);
    target.listeners.get('pointerdown')!();
    await vi.waitFor(() => expect(logs.join()).toContain('沒有音檔 bgm_home_warm_day__v01__r001.ogg'));
    await audio.setEnabled('bgm', false);
    expect(stored.get(AUDIO_SETTINGS_KEY)).toBe('{"bgm":false,"sfx":true}');
    dispose();
  });
});
