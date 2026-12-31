/** 聲音單音 A（D-HL-23、Issue #418 §3）：開關、配樂的播放與暫停、音效。以假播放器測試；開發自測不等於獨立 QA 驗收。 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADOPTED_STORAGE_KEY,
  AUDIO_FILES,
  AUDIO_SETTINGS_KEY,
  BGM_FADE_MS,
  CAT_SFX_COOLDOWN_MS,
  PROP_SFX_MS,
  createAudioController,
  createHomeController,
  parseAudioSettings,
  resolveHomePose,
  type BowlKind,
  type CatCue,
  type CatSfxId,
  type InteractOutcome,
  type ToyThrowOutcome,
  type SfxId,
} from '../src/index';

/** 台北時區 2026-12-30 正午與晚上九點。 */
const NOON = Date.UTC(2026, 11, 30, 4);
const NIGHT = Date.UTC(2026, 11, 30, 13);

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

function rig(options: { saved?: string; needsGesture?: boolean; at?: number; hidden?: boolean; failPlay?: () => boolean } = {}) {
  let time = options.at ?? NOON;
  let id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const calls: string[] = [];
  const logs: string[] = [];
  const store = new Map<string, string>();
  if (options.saved !== undefined) store.set(AUDIO_SETTINGS_KEY, options.saved);
  const bgm = { track: null as string | null, playing: false, volume: -1 };
  const listeners = new Set<(state: string) => void>();
  const appState = {
    currentState: (options.hidden === true ? 'background' : 'active') as string,
    addEventListener: (_type: 'change', fn: (state: string) => void) => {
      listeners.add(fn);
      return { remove: () => void listeners.delete(fn) };
    },
  };
  const controller = createAudioController({
    bgm: {
      play: (track) => {
        calls.push(`bgm:${track}@${bgm.volume}`);
        if (options.failPlay?.() === true) return Promise.reject(new Error('NotAllowedError'));
        bgm.track = track;
        bgm.playing = true;
        return Promise.resolve();
      },
      setVolume: (v) => void (bgm.volume = v),
      pause: () => {
        calls.push('pause');
        bgm.playing = false;
      },
    },
    sfx: {
      play: (sfx, volume) => void calls.push(`sfx:${sfx}@${volume}`),
      stop: () => void calls.push('stop'),
    },
    kv: { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => void store.set(k, v), removeItem: async (k) => void store.delete(k) },
    appState,
    readNow: () => ({ epochMs: time, offsetMinutes: 480, timeZone: 'Asia/Taipei' }),
    setTimer: (fn, ms) => (timers.set(++id, { at: time + ms, fn }), id),
    clearTimer: (h) => void timers.delete(h as number),
    ...(options.needsGesture === true && { needsGesture: true }),
    log: (m) => logs.push(m),
  });
  const run = async (ms: number): Promise<void> => {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (next === undefined) break;
      timers.delete(next[0]);
      time = next[1].at;
      next[1].fn();
      await flush();
    }
    time = end;
  };
  const to = async (state: 'active' | 'background'): Promise<void> => {
    appState.currentState = state;
    for (const fn of [...listeners]) fn(state);
    await flush();
  };
  return {
    controller, bgm, calls, logs, store, listeners, run, to,
    jump: (at: number) => void (time = at),
    sfxCalls: () => calls.filter((c) => c.startsWith('sfx:')),
    start: async () => {
      const stop = controller.start();
      await flush();
      return stop;
    },
  };
}

describe('開關', () => {
  it('沒存過、格式不對或缺欄位時為開', () => {
    for (const text of [null, '', 'x', 'null', '{}', '{"bgm":"no"}']) expect(parseAudioSettings(text)).toEqual({ bgm: true, sfx: true });
    expect(parseAudioSettings('{"bgm":false}')).toEqual({ bgm: false, sfx: true });
  });

  it('兩個開關各自記住，存在遊戲存檔以外的鍵', async () => {
    const r = rig();
    await r.start();
    await r.controller.setEnabled('bgm', false);
    expect(r.controller.getSettings()).toEqual({ bgm: false, sfx: true });
    await r.controller.setEnabled('sfx', false);
    expect(parseAudioSettings(r.store.get(AUDIO_SETTINGS_KEY) ?? null)).toEqual({ bgm: false, sfx: false });
    expect(AUDIO_SETTINGS_KEY).not.toBe(ADOPTED_STORAGE_KEY);
    expect([...r.store.keys()]).toEqual([AUDIO_SETTINGS_KEY]);
  });

  it('存成關閉時，啟動後不曾出聲', async () => {
    const r = rig({ saved: '{"bgm":false,"sfx":false}' });
    await r.start();
    await r.run(2000);
    r.controller.playSfx('sfx_pour_water');
    expect(r.calls.filter((c) => c.startsWith('bgm:') || c.startsWith('sfx:'))).toEqual([]);
  });

  it('讀取完成前撥動的開關不被存檔蓋掉，另一個開關保留', async () => {
    const r = rig({ saved: '{"bgm":true,"sfx":false}' });
    r.controller.start();
    await r.controller.setEnabled('bgm', false);
    await flush();
    expect(r.controller.getSettings()).toEqual({ bgm: false, sfx: false });
    expect(parseAudioSettings(r.store.get(AUDIO_SETTINGS_KEY) ?? null)).toEqual({ bgm: false, sfx: false });
  });

  it('切換立即生效並通知訂閱者', async () => {
    const r = rig();
    await r.start();
    const seen: boolean[] = [];
    r.controller.subscribe((s) => seen.push(s.bgm));
    void r.controller.setEnabled('bgm', false);
    expect(r.bgm.playing).toBe(false);
    void r.controller.setEnabled('bgm', true);
    expect(r.bgm.playing).toBe(true);
    expect(seen).toEqual([false, true]);
  });
});

describe('配樂', () => {
  it('前景時從無聲在 500 毫秒淡入到 0.34', async () => {
    const r = rig();
    await r.start();
    expect(r.calls).toContain('bgm:bgm_home_warm_day@0');
    await r.run(BGM_FADE_MS / 2);
    expect(r.bgm.volume).toBeCloseTo(0.17);
    await r.run(BGM_FADE_MS / 2);
    expect(r.bgm.volume).toBeCloseTo(0.34);
  });

  it('夜晚播夜間曲', async () => {
    const r = rig({ at: NIGHT });
    await r.start();
    expect(r.bgm.track).toBe('bgm_home_warm_night');
  });

  it('天黑時先淡出日間曲，無聲後才換夜間曲再淡入', async () => {
    const r = rig();
    await r.start();
    await r.run(BGM_FADE_MS);
    r.jump(NIGHT - 60_000);
    // 跳到日落後，由日夜計時器最晚一分鐘內通知
    await r.run(60_000);
    await r.run(BGM_FADE_MS * 2);
    expect(r.calls.filter((c) => c.startsWith('bgm:'))).toEqual(['bgm:bgm_home_warm_day@0', 'bgm:bgm_home_warm_night@0']);
    expect(r.bgm.volume).toBeCloseTo(0.34);
  });

  it('退到背景立即暫停，回前景再淡入', async () => {
    const r = rig();
    await r.start();
    await r.run(BGM_FADE_MS);
    await r.to('background');
    expect(r.bgm.playing).toBe(false);
    await r.run(5000);
    expect(r.bgm.playing).toBe(false);
    await r.to('active');
    expect(r.bgm).toMatchObject({ playing: true, volume: 0 });
    await r.run(BGM_FADE_MS);
    expect(r.bgm.volume).toBeCloseTo(0.34);
  });

  it('啟動時不在前景就不播', async () => {
    const r = rig({ hidden: true });
    await r.start();
    expect(r.bgm.playing).toBe(false);
  });

  it('失去音訊焦點時暫停，取回或回到前景後恢復', async () => {
    const r = rig();
    await r.start();
    r.controller.setInterrupted(true);
    expect(r.bgm.playing).toBe(false);
    r.controller.setInterrupted(false);
    expect(r.bgm.playing).toBe(true);
    r.controller.setInterrupted(true);
    await r.to('background');
    await r.to('active');
    expect(r.bgm.playing).toBe(true);
  });

  it('別的 App 在播音樂：配樂讓位、音效照常；對方停止或回到前景後恢復', async () => {
    const r = rig();
    await r.start();
    r.controller.setOtherMusic(true);
    expect(r.bgm.playing).toBe(false);
    r.controller.playSfx('sfx_pour_water');
    expect(r.calls.some((c) => c.includes('sfx_pour_water'))).toBe(true);
    r.controller.setOtherMusic(false);
    expect(r.bgm.playing).toBe(true);
    r.controller.setOtherMusic(true);
    await r.to('background');
    await r.to('active');
    expect(r.bgm.playing).toBe(true);
  });

  it('網頁在第一次點擊前不播，點擊當下就開始', async () => {
    const r = rig({ needsGesture: true });
    await r.start();
    r.controller.playSfx('sfx_pour_water');
    expect(r.bgm.playing).toBe(false);
    r.controller.unlock();
    expect(r.calls.at(-1)).toBe('bgm:bgm_home_warm_day@0');
    r.controller.unlock();
    expect(r.calls.filter((c) => c.startsWith('bgm:'))).toHaveLength(1);
  });

  it('播放失敗只記錄，下次點擊重試', async () => {
    let fail = true;
    const r = rig({ failPlay: () => fail });
    await r.start();
    await r.run(BGM_FADE_MS);
    expect(r.bgm.playing).toBe(false);
    expect(r.logs.join()).toContain('NotAllowedError');
    fail = false;
    r.controller.unlock();
    await r.run(BGM_FADE_MS);
    expect(r.bgm.volume).toBeCloseTo(0.34);
  });

  it('停止後暫停並解除監聽，可以再啟動', async () => {
    const r = rig();
    const stop = await r.start();
    stop();
    expect(r.bgm.playing).toBe(false);
    expect(r.listeners.size).toBe(0);
    await r.start();
    expect(r.bgm.playing).toBe(true);
  });
});

describe('音效', () => {
  it('音量 0.40；先停掉上一個，250 毫秒內不重播同一音效', async () => {
    const r = rig();
    await r.start();
    r.controller.playSfx('sfx_ball_toss');
    expect(r.calls.slice(-2)).toEqual(['stop', 'sfx:sfx_ball_toss@0.4']);
    await r.run(249);
    r.controller.playSfx('sfx_ball_toss');
    r.controller.playSfx('sfx_pour_water');
    await r.run(1);
    r.controller.playSfx('sfx_ball_toss');
    expect(r.sfxCalls()).toEqual(['sfx:sfx_ball_toss@0.4', 'sfx:sfx_pour_water@0.4', 'sfx:sfx_ball_toss@0.4']);
  });

  it('不在前景、被中斷或關掉時不播', async () => {
    const r = rig();
    await r.start();
    await r.to('background');
    r.controller.playSfx('sfx_cat_door_open');
    await r.to('active');
    r.controller.setInterrupted(true);
    r.controller.playSfx('sfx_cat_door_open');
    r.controller.setInterrupted(false);
    await r.controller.setEnabled('sfx', false);
    r.controller.playSfx('sfx_cat_door_open');
    expect(r.sfxCalls()).toEqual([]);
    expect(r.bgm.playing).toBe(true);
  });

  it('退到背景停掉道具音效，但讓放養出門的貓門聲播完', async () => {
    const r = rig();
    await r.start();
    for (const [sfx, stopped] of [['sfx_pour_water', true], ['sfx_cat_door_open', false]] as const) {
      r.controller.playSfx(sfx);
      r.calls.length = 0;
      await r.to('background');
      expect(r.calls.includes('stop')).toBe(stopped);
      await r.to('active');
    }
  });
});

const CATS: readonly CatSfxId[] = [
  'sfx_cat_happy_meow', 'sfx_cat_content_purr', 'sfx_cat_protest', 'sfx_cat_food_anticipation',
  'sfx_cat_play_invite', 'sfx_cat_wake_up', 'sfx_cat_curious', 'sfx_cat_angry',
];

describe('貓叫', () => {
  it('8 支都有檔名，音檔都在', () => {
    for (const id of CATS) {
      expect(AUDIO_FILES[id]).toBe(`${id}__v01__r001.wav`);
      expect(existsSync(join(import.meta.dirname, '../../../assets/audio', AUDIO_FILES[id]))).toBe(true);
    }
  });

  it('先停掉上一聲；1200 毫秒內任何貓叫都不再播', async () => {
    const r = rig();
    await r.start();
    r.controller.playCat('sfx_cat_curious');
    expect(r.calls.slice(-2)).toEqual(['stop', 'sfx:sfx_cat_curious@0.4']);
    await r.run(CAT_SFX_COOLDOWN_MS - 1);
    r.controller.playCat('sfx_cat_curious');
    r.controller.playCat('sfx_cat_angry');
    expect(r.sfxCalls()).toHaveLength(1);
    await r.run(1);
    r.controller.playCat('sfx_cat_angry');
    expect(r.calls.slice(-2)).toEqual(['stop', 'sfx:sfx_cat_angry@0.4']);
  });

  it('被摸得開心時喵與呼嚕輪流；冷卻中沒播的不算一次', async () => {
    const r = rig();
    await r.start();
    for (let i = 0; i < 3; i++) {
      r.controller.playCat('pleased');
      r.controller.playCat('pleased');
      await r.run(CAT_SFX_COOLDOWN_MS);
    }
    expect(r.sfxCalls()).toEqual(['sfx:sfx_cat_happy_meow@0.4', 'sfx:sfx_cat_content_purr@0.4', 'sfx:sfx_cat_happy_meow@0.4']);
  });

  it('道具聲還在播時等它播完，只留最新的一聲', async () => {
    const r = rig();
    await r.start();
    r.controller.playSfx('sfx_pour_kibble');
    r.controller.playCat('sfx_cat_curious');
    r.controller.playCat('sfx_cat_food_anticipation');
    await r.run(PROP_SFX_MS.sfx_pour_kibble - 1);
    expect(r.sfxCalls()).toEqual(['sfx:sfx_pour_kibble@0.4']);
    await r.run(1);
    expect(r.sfxCalls()).toEqual(['sfx:sfx_pour_kibble@0.4', 'sfx:sfx_cat_food_anticipation@0.4']);
    await r.run(5000);
    expect(r.sfxCalls()).toHaveLength(2);
  });

  it('關掉音效、退到背景、被中斷、停止：立即停掉，等著的也取消，之後不出聲', async () => {
    const cuts: ((r: ReturnType<typeof rig>, stop: () => void) => unknown)[] = [
      (r) => r.controller.setEnabled('sfx', false),
      (r) => r.to('background'),
      (r) => r.controller.setInterrupted(true),
      (_, stop) => stop(),
    ];
    for (const cut of cuts) {
      for (const waiting of [false, true]) {
        const r = rig();
        const stop = await r.start();
        if (waiting) r.controller.playSfx('sfx_ball_toss');
        r.controller.playCat('sfx_cat_play_invite');
        r.calls.length = 0;
        await cut(r, stop);
        expect(r.calls).toContain('stop');
        await r.run(5000);
        r.controller.playCat('sfx_cat_curious');
        expect(r.sfxCalls()).toEqual([]);
      }
    }
  });

  it('出門的貓門聲在背景播完，等著的貓叫取消', async () => {
    const r = rig();
    await r.start();
    r.controller.playSfx('sfx_cat_door_open');
    r.controller.playCat('sfx_cat_curious');
    r.calls.length = 0;
    await r.to('background');
    expect(r.calls).not.toContain('stop');
    await r.run(5000);
    expect(r.sfxCalls()).toEqual([]);
  });

  it('放養：App 在背景或畫面關掉仍播，不播配樂；開關、中斷與冷卻照樣有效', async () => {
    const r = rig();
    const stop = await r.start();
    await r.to('background');
    r.calls.length = 0;
    r.controller.playCat('sfx_cat_curious', true);
    r.controller.playCat('sfx_cat_angry', true);
    expect(r.calls).toEqual(['stop', 'sfx:sfx_cat_curious@0.4']);
    await r.run(5000);
    r.controller.setInterrupted(true);
    r.controller.playCat('sfx_cat_curious', true);
    r.controller.setInterrupted(false);
    expect(r.sfxCalls()).toHaveLength(1);
    stop();
    r.controller.playCat('sfx_cat_angry', true);
    expect(r.sfxCalls()).toHaveLength(2);
    await r.run(5000);
    await r.controller.setEnabled('sfx', false);
    r.controller.playCat('sfx_cat_angry', true);
    expect(r.sfxCalls()).toHaveLength(2);
    expect(r.calls.some((c) => c.startsWith('bgm:'))).toBe(false);
  });
});

describe('首頁動作的音效', () => {
  function home(outcome: InteractOutcome, throwToy?: () => Promise<ToyThrowOutcome>) {
    const heard: SfxId[] = [];
    const cats: CatCue[] = [];
    let state = { coreAnimIndex: 0 };
    const timers: (() => void)[] = [];
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      interact: async () => outcome,
      onSfx: (sfx) => heard.push(sfx),
      onCat: (cue) => cats.push(cue),
      ...(throwToy !== undefined && { throwToy }),
      setTimer: (fn) => timers.push(fn),
      clearTimer: () => undefined,
      onChange: (s) => void (state = s),
    });
    return { c, heard, cats, finish: () => timers.splice(0).forEach((fn) => fn()), state: () => state };
  }
  const bowl = (value: 'filled' | 'full', reward = 0): InteractOutcome => ({ ok: true, hiss: false, care: { bowl: value, reward } });

  it('倒飼料、倒水成功才出聲，有連續照顧獎勵時也出聲', async () => {
    for (const [kind, sfx] of [['food', 'sfx_pour_kibble'], ['water', 'sfx_pour_water']] as const satisfies readonly (readonly [BowlKind, SfxId])[]) {
      for (const reward of [0, 5]) {
        const h = home(bowl('filled', reward));
        await (kind === 'food' ? h.c.eat() : h.c.water());
        expect(h.heard).toEqual([sfx]);
      }
      const full = home(bowl('full'));
      await (kind === 'food' ? full.c.eat() : full.c.water());
      expect(full.heard).toEqual([]);
      const failed = home({ ok: false, message: '存檔失敗' });
      await (kind === 'food' ? failed.c.eat() : failed.c.water());
      expect(failed.heard).toEqual([]);
    }
  });

  it('打開門鎖出聲，上鎖或失敗不出聲', async () => {
    const h = home({ ok: true, hiss: false });
    await h.c.setDoor(true);
    expect(h.heard).toEqual([]);
    await h.c.setDoor(false);
    expect(h.heard).toEqual(['sfx_cat_door_open']);
    const failed = home({ ok: false, message: '存檔失敗' });
    await failed.c.setDoor(false);
    expect(failed.heard).toEqual([]);
  });

  it('玩具開始動時出聲一次', async () => {
    for (const [toy, sfx] of [['yarn', 'sfx_ball_toss'], ['wand', 'sfx_feather_wand']] as const) {
      const h = home({ ok: true, hiss: false });
      await h.c.play(toy);
      await h.c.play(toy);
      expect(h.heard).toEqual([sfx]);
      h.finish();
      await h.c.play(toy);
      expect(h.heard).toEqual([sfx, sfx]);
    }
  });

  it('貓不想玩時，球還在滾又丟一次，每次都出聲', async () => {
    const h = home({ ok: true, hiss: false }, async () => ({ ok: true, joined: false, situation: 'awake', hiss: false }));
    await h.c.play('yarn');
    await h.c.play('yarn');
    expect(h.heard).toEqual(['sfx_ball_toss', 'sfx_ball_toss']);
  });

  it('摸貓、睡覺中玩不出聲', async () => {
    const h = home({ ok: true, hiss: false });
    await h.c.pet();
    h.finish();
    await h.c.sleep();
    await h.c.play('yarn');
    expect(h.heard).toEqual([]);
  });

  it('摸貓照結算結果叫，沒有結果就不叫', async () => {
    const h = home({ ok: true, hiss: false, cue: 'pleased' });
    await h.c.pet();
    h.finish();
    expect(h.cats).toEqual(['pleased']);
    const quiet = home({ ok: false, message: '存檔失敗' });
    await quiet.c.pet();
    expect(quiet.cats).toEqual([]);
  });

  it('倒飼料先有倒飼料聲，貓才期待', async () => {
    const h = home({ ...(bowl('filled') as Extract<InteractOutcome, { ok: true }>), cue: 'sfx_cat_food_anticipation' });
    await h.c.eat();
    expect([h.heard, h.cats]).toEqual([['sfx_pour_kibble'], ['sfx_cat_food_anticipation']]);
  });

  it('玩具：開始玩叫一次，不理會不叫，吵到生氣是生氣，睡著被叫醒是睡醒', async () => {
    const toss = (over: Partial<Extract<ToyThrowOutcome, { ok: true }>>) => async (): Promise<ToyThrowOutcome> => ({ ok: true, joined: true, situation: 'awake', hiss: false, ...over });
    const cases = [
      [{}, ['sfx_cat_play_invite']],
      [{ joined: false }, []],
      [{ joined: false, hiss: true }, ['sfx_cat_angry']],
      [{ situation: 'asleep' }, ['sfx_cat_wake_up', 'sfx_cat_play_invite']],
    ] as const;
    for (const [over, cats] of cases) {
      const h = home({ ok: true, hiss: false }, toss(over));
      await h.c.play('wand');
      h.finish();
      expect(h.cats).toEqual(cats);
    }
  });

  it('按叫醒才有睡醒聲，按睡覺沒有', async () => {
    const h = home({ ok: true, hiss: false });
    await h.c.wake();
    await h.c.sleep();
    expect(h.cats).toEqual([]);
    await h.c.wake();
    expect(h.cats).toEqual(['sfx_cat_wake_up']);
  });

  it('待機姿勢自己改變時不叫', () => {
    const h = home({ ok: true, hiss: false });
    for (const animationId of ['belly_roll', 'run_chase', 'waking', 'turn_back_angry', 'sleep'] as const) {
      h.c.setBasePose(resolveHomePose({
        decision: { animationId, tailState: 'neutral', iconIds: [], soundId: 'purr', durationMs: 0 },
        display: { isSleeping: animationId === 'sleep', isHealthCritical: false }, startedAt: 0, endsAt: null, motionIntent: 'hold',
      }, 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: true }).pose);
    }
    expect([h.heard, h.cats]).toEqual([[], []]);
  });
});
