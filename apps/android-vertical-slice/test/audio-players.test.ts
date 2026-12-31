import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUDIO_FILES, createAudioController, type BgmTrackId, type SfxId } from '@shinuan/pet-session';
import { describe, expect, it } from 'vitest';
import { AUDIO_FOCUS_EVENT, AUDIO_MODULE_NAME, createAudioPlayers, type NativeAudio } from '../src/platform/audio-players';

const SFX = Object.keys(AUDIO_FILES).filter((id) => id.startsWith('sfx_')) as SfxId[];
const BGM = Object.keys(AUDIO_FILES).filter((id) => id.startsWith('bgm_')) as BgmTrackId[];

function setup(playBgm: () => Promise<void> = async () => undefined) {
  const calls: string[] = [];
  const focus = new Set<(payload: unknown) => void>();
  const native: NativeAudio = {
    playBgm: (file) => {
      calls.push(`playBgm ${file}`);
      return playBgm();
    },
    setBgmVolume: (volume) => void calls.push(`volume ${volume}`),
    pauseBgm: () => void calls.push('pauseBgm'),
    preloadSfx: (files) => void calls.push(`preload ${files.join(',')}`),
    playSfx: async (file, volume) => void calls.push(`playSfx ${file} ${volume}`),
    stopSfx: () => void calls.push('stopSfx'),
  };
  const players = createAudioPlayers({
    native,
    subscribeFocus: (listener) => {
      focus.add(listener);
      return () => void focus.delete(listener);
    },
  });
  return { calls, players, emit: (payload: unknown) => focus.forEach((listener) => listener(payload)) };
}

describe('手機播放器橋接（D-HL-23）', () => {
  it('建立時先載入全部道具音效，曲名與音效換成檔名', async () => {
    const { calls, players } = setup();
    expect(calls).toEqual([`preload ${SFX.map((id) => AUDIO_FILES[id]).join(',')}`]);
    calls.length = 0;
    for (const id of BGM) await players.bgm.play(id);
    for (const id of SFX) await players.sfx.play(id, 0.4);
    players.bgm.setVolume(0.34);
    players.bgm.pause();
    players.sfx.stop();
    expect(calls).toEqual([
      ...BGM.map((id) => `playBgm ${AUDIO_FILES[id]}`),
      ...SFX.map((id) => `playSfx ${AUDIO_FILES[id]} 0.4`),
      'volume 0.34', 'pauseBgm', 'stopSfx',
    ]);
  });

  it('焦點通知轉成 true／false，內容不對的不理會，取消後不再收到', () => {
    const { players, emit } = setup();
    const seen: boolean[] = [];
    const off = players.onInterrupted((lost) => seen.push(lost));
    const others: boolean[] = [];
    players.onOtherMusic((playing) => others.push(playing));
    for (const payload of [{ lost: true }, null, {}, { lost: 'x' }, { otherMusic: true }, { lost: false }, { otherMusic: false }]) emit(payload);
    off();
    emit({ lost: true });
    expect(seen).toEqual([true, false]);
    expect(others).toEqual([true, false]);
  });

  it('原生模組不存在時播放失敗、其餘不做事', async () => {
    const players = createAudioPlayers({ native: null, subscribeFocus: () => () => undefined });
    await expect(players.bgm.play('bgm_home_warm_day')).rejects.toThrow('not linked');
    await expect(players.sfx.play('sfx_pour_water', 0.4)).rejects.toThrow('not linked');
    players.bgm.setVolume(1);
    players.bgm.pause();
    players.sfx.stop();
  });

  it('接上共用層：失去焦點暫停，取回後接著播；播放失敗只記錄', async () => {
    let fail = false;
    const { calls, players, emit } = setup(async () => {
      if (fail) throw new Error('拿不到音訊焦點');
    });
    const logs: string[] = [];
    const audio = createAudioController({
      bgm: players.bgm,
      sfx: players.sfx,
      kv: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
      appState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
      readNow: () => ({ epochMs: Date.UTC(2026, 11, 30, 4), offsetMinutes: 480, timeZone: 'Asia/Taipei' }),
      setTimer: () => 0,
      clearTimer: () => undefined,
      log: (message) => logs.push(message),
    });
    players.onInterrupted(audio.setInterrupted);
    const stop = audio.start();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const plays = () => calls.filter((c) => c.startsWith('playBgm'));
    expect(plays()).toEqual(['playBgm bgm_home_warm_day__v01__r001.ogg']);
    emit({ lost: true });
    expect(calls.at(-1)).toBe('pauseBgm');
    fail = true;
    emit({ lost: false });
    expect(plays()).toHaveLength(2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(logs).toEqual([expect.stringContaining('拿不到音訊焦點')]);
    stop();
  });
});

describe('原生接線（D-HL-23）', () => {
  const android = join(import.meta.dirname, '..', 'android', 'app');
  const java = join(android, 'src', 'main', 'java', 'com', 'shinuan', 'vslice');
  const module = readFileSync(join(java, 'audio', 'AudioModule.kt'), 'utf8');

  it('模組名稱、事件與方法對齊 JS 端，且已登錄', () => {
    expect(module).toContain(`NAME = "${AUDIO_MODULE_NAME}"`);
    expect(module).toContain(`EVENT_AUDIO_FOCUS = "${AUDIO_FOCUS_EVENT}"`);
    const methods = [...module.matchAll(/@ReactMethod\s+fun (\w+)\(/g)].map((m) => m[1]);
    expect(methods).toEqual(['playBgm', 'setBgmVolume', 'pauseBgm', 'preloadSfx', 'playSfx', 'stopSfx']);
    expect(readFileSync(join(java, 'MainApplication.kt'), 'utf8')).toContain('add(com.shinuan.vslice.audio.AudioPackage())');
  });

  it('音檔由 Gradle 直接取自 assets/audio，檔名符合原生允許的格式', () => {
    const gradle = readFileSync(join(android, 'build.gradle'), 'utf8');
    expect(gradle).toContain('fileTree(layout.projectDirectory.dir("../../../../assets/audio")) { include "*.ogg", "*.wav" }');
    const safe = new RegExp(/SAFE_FILE = Regex\("(.+)"\)/.exec(module)![1]!.replaceAll('\\\\', '\\'));
    for (const [id, file] of Object.entries(AUDIO_FILES)) {
      expect(file).toMatch(safe);
      expect(file.startsWith(`${id}__`), file).toBe(true);
      expect(existsSync(join(import.meta.dirname, '../../../assets/audio', file)), file).toBe(true);
    }
  });
});
