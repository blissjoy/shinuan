/**
 * 聲音單 音 C2（D-HL-23）：手機接線。開發自測不等於獨立 QA 驗收。
 * App.tsx 匯入 React Native，純 Node 無法載入；接線以原文比對。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADOPTED_STORAGE_KEY, AUDIO_SETTINGS_KEY } from '@shinuan/pet-session';

vi.mock('react-native', () => ({ AppState: {} }));
const { createAppAudio } = await import('../src/platform/app-audio');
const { roamingSfx } = await import('../src/overlay/roaming-sfx');
const { clearAllPersisted } = await import('../src/view-model/adoption-ux');

function memoryKv() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => void data.set(k, v),
    removeItem: async (k: string) => void data.delete(k),
  };
}

function setup(kv = memoryKv(), fail = false) {
  let change: (state: string) => void = () => {};
  let focus: ((lost: boolean) => void) | null = null;
  let other: ((playing: boolean) => void) | null = null;
  const appState = { currentState: 'active', addEventListener: (_: 'change', fn: (state: string) => void) => { change = fn; return { remove: () => { change = () => {}; } }; } };
  const play = async (): Promise<void> => { if (fail) throw new Error('找不到音檔'); };
  const players = {
    bgm: { play: vi.fn(play), setVolume: vi.fn(), pause: vi.fn() },
    sfx: { play: vi.fn(play), stop: vi.fn() },
    onInterrupted: (fn: (lost: boolean) => void) => { focus = fn; return () => { focus = null; }; },
    onOtherMusic: (fn: (playing: boolean) => void) => { other = fn; return () => { other = null; }; },
  };
  const log = vi.fn();
  const app = createAppAudio({ kv, appState, log }, players);
  const go = (state: string): void => { appState.currentState = state; change(state); };
  return { ...app, kv, players, log, go, focus: () => focus, other: () => other };
}
const settle = () => vi.advanceTimersByTimeAsync(600);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('聲音控制器接線', () => {
  it('前景播放配樂；離開前景與失去焦點時暫停；停止後取消焦點訂閱', async () => {
    const t = setup();
    const stop = t.start();
    await settle();
    expect(t.players.bgm.play).toHaveBeenCalledTimes(1);
    t.go('background');
    expect(t.players.bgm.pause).toHaveBeenCalledTimes(1);
    t.audio.playSfx('sfx_cat_door_open');
    expect(t.players.sfx.play).not.toHaveBeenCalled();
    t.go('active');
    await settle();
    t.focus()!(true);
    expect(t.players.bgm.pause).toHaveBeenCalledTimes(2);
    stop();
    expect(t.focus()).toBeNull();
    expect(t.other()).toBeNull();
  });

  it('別的 App 在播音樂時配樂暫停，音效照常', async () => {
    const t = setup();
    t.start();
    await settle();
    t.other()!(true);
    expect(t.players.bgm.pause).toHaveBeenCalledTimes(1);
    t.audio.playSfx('sfx_ball_toss');
    expect(t.players.sfx.play).toHaveBeenCalledTimes(1);
  });

  it('缺音檔時只記錄', async () => {
    const t = setup(memoryKv(), true);
    t.start();
    await settle();
    t.audio.playSfx('sfx_ball_toss');
    await settle();
    expect(t.log.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('放養中點貓：App 在背景仍叫一聲，不恢復配樂；關掉音效就不叫', async () => {
    const t = setup();
    t.start();
    await settle();
    t.go('background');
    roamingSfx.play('sfx_cat_curious');
    expect(t.players.sfx.play).toHaveBeenCalledWith('sfx_cat_curious', 0.4);
    expect(t.players.bgm.play).toHaveBeenCalledTimes(1);
    await t.audio.setEnabled('sfx', false);
    await vi.advanceTimersByTimeAsync(2000);
    roamingSfx.play('sfx_cat_curious');
    expect(t.players.sfx.play).toHaveBeenCalledTimes(1);
  });

  it('開關在清除資料重來與重開 App 後保留', async () => {
    const kv = memoryKv();
    kv.data.set(ADOPTED_STORAGE_KEY, '{}');
    const first = setup(kv);
    first.start();
    await settle();
    await first.audio.setEnabled('bgm', false);
    expect(await clearAllPersisted(kv)).toEqual({ ok: true });
    expect([...kv.data.keys()]).toEqual([AUDIO_SETTINGS_KEY]);
    const second = setup(kv);
    second.start();
    await settle();
    expect(second.audio.getSettings()).toEqual({ bgm: false, sfx: true });
    expect(second.players.bgm.play).not.toHaveBeenCalled();
  });
});

describe('App 接線', () => {
  const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8').replaceAll('\r\n', '\n');

  it('只建立一次，貓家控制器、放養出門與叫回家都接上，齒輪選單拿到開關', () => {
    expect(app.match(/createAppAudio\(/g)).toHaveLength(1);
    expect(app).toContain('useEffect(() => startAudio(), [startAudio]);');
    expect(app).toContain('onSfx: audio.playSfx,');
    expect(app).toContain('onCat: audio.playCat,');
    expect(app).toMatch(/const onNamed = \(\): void => \{\s+setAdoptedCard\(true\);\s+audio\.playCat\('sfx_cat_happy_meow'\);/);
    expect(app).toContain("if (how === 'called') audio.playSfx('sfx_cat_door_open');");
    expect(app).toMatch(/onWentOut: \(kittenId, byItself\) => \{[^}]*audio\.playSfx\('sfx_cat_door_open'\);\s+void petCare\.recordWentOut\(kittenId, byItself\);/);
    expect(app).toContain('audioSwitches={<HomeAudioSwitches audio={audio} />}');
  });
});
