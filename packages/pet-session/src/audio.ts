/**
 * 背景音樂、道具音效與貓叫的共用邏輯（聲音單 D-HL-23、Issue #418 §3；手機與網頁共用）。
 *
 * 這裡決定播哪首、何時暫停、淡入淡出、音效防連點與兩個開關；實際出聲由平台注入的播放器負責。
 * 開關是裝置設定，存在自己的鍵，不進遊戲存檔，重置也不清除。
 * 播放器的任何失敗只記錄，不影響遊戲。
 */
import type { AsyncKeyValueStorage } from './adopted-save';
import { watchDayNight, type DayNightInput } from './day-night';
import type { TickerAppState } from './foreground-ticker';

export type BgmTrackId = 'bgm_home_warm_day' | 'bgm_home_warm_night';
export type PropSfxId = 'sfx_pour_kibble' | 'sfx_pour_water' | 'sfx_ball_toss' | 'sfx_feather_wand' | 'sfx_cat_door_open';
/** 貓叫（SHINUAN-AUDIO-01）；只在玩家操作後播，由 `playCat` 播放。 */
export type CatSfxId =
  | 'sfx_cat_happy_meow'
  | 'sfx_cat_content_purr'
  | 'sfx_cat_protest'
  | 'sfx_cat_food_anticipation'
  | 'sfx_cat_play_invite'
  | 'sfx_cat_wake_up'
  | 'sfx_cat_curious'
  | 'sfx_cat_angry';
export type SfxId = PropSfxId | CatSfxId;
/** 要貓叫的事；`pleased`（被摸得開心）由開心喵與呼嚕輪流。 */
export type CatCue = CatSfxId | 'pleased';

/** `assets/audio/` 底下的檔名；換版時改這裡（事件、變體與版本見 `assets/registry/audio.registry.json`）。 */
export const AUDIO_FILES: Readonly<Record<BgmTrackId | SfxId, string>> = Object.freeze({
  bgm_home_warm_day: 'bgm_home_warm_day__v01__r001.ogg',
  bgm_home_warm_night: 'bgm_home_warm_night__v01__r001.ogg',
  sfx_pour_kibble: 'sfx_pour_kibble__v01__r001.ogg',
  sfx_pour_water: 'sfx_pour_water__v01__r001.ogg',
  sfx_ball_toss: 'sfx_ball_toss__v01__r001.ogg',
  sfx_feather_wand: 'sfx_feather_wand__v01__r001.ogg',
  sfx_cat_door_open: 'sfx_cat_door_open__v01__r001.wav',
  sfx_cat_happy_meow: 'sfx_cat_happy_meow__v01__r001.wav',
  sfx_cat_content_purr: 'sfx_cat_content_purr__v01__r001.wav',
  sfx_cat_protest: 'sfx_cat_protest__v01__r001.wav',
  sfx_cat_food_anticipation: 'sfx_cat_food_anticipation__v01__r001.wav',
  sfx_cat_play_invite: 'sfx_cat_play_invite__v01__r001.wav',
  sfx_cat_wake_up: 'sfx_cat_wake_up__v01__r001.wav',
  sfx_cat_curious: 'sfx_cat_curious__v01__r001.wav',
  sfx_cat_angry: 'sfx_cat_angry__v01__r001.wav',
});

/** 音量依 PO 試聽接受的試聽頁（D-HL-23）。 */
export const BGM_VOLUME = 0.34;
export const SFX_VOLUME = 0.4;
/** 淡入與淡出各自的時間。 */
export const BGM_FADE_MS = 500;
export const BGM_FADE_STEP_MS = 50;
/** 同一音效在這段時間內不重播。 */
export const SFX_REPEAT_MS = 250;
/** 兩聲貓叫至少相隔這麼久，不論是不是同一種。 */
export const CAT_SFX_COOLDOWN_MS = 1200;
/** 道具音效的長度；同時只播一個聲音，貓叫等道具聲播完再接。 */
export const PROP_SFX_MS: Readonly<Record<PropSfxId, number>> = Object.freeze({
  sfx_pour_kibble: 1420,
  sfx_pour_water: 1700,
  sfx_ball_toss: 1120,
  sfx_feather_wand: 1180,
  sfx_cat_door_open: 900,
});

export interface BgmPlayer {
  /** 循環播放；與目前載入的是同一首時從暫停處接著播，否則換成這首從頭播（同時只有一首）。 */
  play(track: BgmTrackId): void | Promise<void>;
  /** 0～1；換首後仍有效。 */
  setVolume(volume: number): void;
  pause(): void;
}

export interface SfxPlayer {
  play(id: SfxId, volume: number): void | Promise<void>;
  /** 停掉正在播的音效；沒在播時不做事。 */
  stop(): void;
}

export interface AudioSettings {
  /** 背景音樂。 */
  readonly bgm: boolean;
  /** 音效。 */
  readonly sfx: boolean;
}

export const AUDIO_SETTINGS_KEY = 'shinuan.vslice.audio.v1';
export const DEFAULT_AUDIO_SETTINGS: AudioSettings = Object.freeze({ bgm: true, sfx: true });
export const AUDIO_SETTING_LABELS: Readonly<Record<keyof AudioSettings, string>> = Object.freeze({ bgm: '背景音樂', sfx: '音效' });

/** 沒存過、格式不對或缺欄位時該項用預設值。 */
export function parseAudioSettings(text: string | null): AudioSettings {
  let raw: unknown = null;
  try {
    raw = text === null ? null : JSON.parse(text);
  } catch {
    raw = null;
  }
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof AudioSettings, unknown>>;
  return {
    bgm: typeof o.bgm === 'boolean' ? o.bgm : DEFAULT_AUDIO_SETTINGS.bgm,
    sfx: typeof o.sfx === 'boolean' ? o.sfx : DEFAULT_AUDIO_SETTINGS.sfx,
  };
}

export interface AudioControllerDeps {
  readonly bgm: BgmPlayer;
  readonly sfx: SfxPlayer;
  readonly kv: AsyncKeyValueStorage;
  /** 手機為 AppState，網頁為頁面可見狀態；只有 `active` 算前景。 */
  readonly appState: TickerAppState;
  /** 現在時間、時差與時區，決定日間曲或夜晚曲。 */
  readonly readNow: () => DayNightInput;
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
  /** 網頁：第一次 `unlock()` 之前不出聲。 */
  readonly needsGesture?: boolean;
  readonly log?: (message: string) => void;
}

export interface AudioController {
  /** 讀取開關並開始跟著前景與日夜播放；回傳停止函式，停止後可再次呼叫。 */
  start(): () => void;
  /** 開關目前的值。 */
  getSettings(): AudioSettings;
  subscribe(listener: (settings: AudioSettings) => void): () => void;
  /** 立即生效並記住。 */
  setEnabled(channel: keyof AudioSettings, value: boolean): Promise<void>;
  /** 動作真的發生時呼叫；開關關閉、不在前景、被中斷或 250 毫秒內重複時不播。 */
  playSfx(id: PropSfxId): void;
  /**
   * 玩家操作讓貓有反應時呼叫；不可用於待機或自動行為。道具聲還在播就等它播完，只留最新的一聲；冷卻中不播。
   * [roaming]：玩家點了桌面上的貓。這時 App 在背景，仍照音效開關與中斷狀態播放，且不等待。
   */
  playCat(cue: CatCue, roaming?: boolean): void;
  /** 使用者點擊時呼叫，可重複呼叫：解除自動播放限制，先前播放失敗時在這裡重試。 */
  unlock(): void;
  /** 失去（true）或取回（false）音訊焦點；回到前景時自動解除。 */
  setInterrupted(value: boolean): void;
  /** 別的 App 正在播音樂（true）：只有配樂讓位，音效照常（D-HL-25）；回到前景時自動解除並重新確認。 */
  setOtherMusic(value: boolean): void;
}

export function createAudioController(deps: AudioControllerDeps): AudioController {
  const log = deps.log ?? (() => undefined);
  let settings = DEFAULT_AUDIO_SETTINGS;
  /** 讀到存下的開關前不出聲，關掉音樂的人開啟時才不會先聽到一下。 */
  let loaded = false;
  /** 讀取完成前玩家已經撥過的開關，以玩家的為準。 */
  let touched: Partial<AudioSettings> = {};
  let run = 0;
  let running = false;
  let foreground = false;
  let interrupted = false;
  let otherMusic = false;
  let unlocked = deps.needsGesture !== true;
  let night = false;
  /** 播放器正在播的曲子；暫停或沒播為 null。 */
  let playing: BgmTrackId | null = null;
  /** 淡入淡出的位置，0～BGM_STEPS。 */
  let step = 0;
  let timer: { readonly handle: unknown } | null = null;
  let attempt = 0;
  const lastSfx = new Map<SfxId, number>();
  let lastPlayed: SfxId | null = null;
  /** 正在播的道具聲的起訖時間。 */
  let prop = { from: 0, until: 0 };
  let lastCatAt: number | null = null;
  /** 下一次 `pleased` 用呼嚕。 */
  let purrNext = false;
  /** 等道具聲播完的貓叫。 */
  let waitingCat: { readonly cue: CatCue; readonly timer: unknown } | null = null;
  const listeners = new Set<(settings: AudioSettings) => void>();
  let writing: Promise<unknown> = Promise.resolve();
  const BGM_STEPS = BGM_FADE_MS / BGM_FADE_STEP_MS;

  const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  /** 呼叫播放器；例外與失敗的 Promise 都只記錄。 */
  const guard = (label: string, job: () => void | Promise<void>, onFail?: () => void): void => {
    const failed = (e: unknown): void => {
      log(`audio: ${label}失敗（${errorText(e)}）`);
      onFail?.();
    };
    try {
      const result = job();
      if (result !== undefined) void result.catch(failed);
    } catch (e) {
      failed(e);
    }
  };

  const audible = (): boolean => running && foreground && !interrupted && unlocked;

  const stopTimer = (): void => {
    if (timer !== null) deps.clearTimer(timer.handle);
    timer = null;
  };
  const writeVolume = (): void => guard('調整配樂音量', () => deps.bgm.setVolume((BGM_VOLUME * step) / BGM_STEPS));
  const wanted = (): BgmTrackId | null =>
    loaded && settings.bgm && !otherMusic && audible() ? (night ? 'bgm_home_warm_night' : 'bgm_home_warm_day') : null;

  const begin = (track: BgmTrackId): void => {
    const mine = ++attempt;
    playing = track;
    step = 0;
    writeVolume();
    // 被擋下（自動播放限制、解碼失敗、拿不到音訊焦點）就當作沒在播，下次狀態改變或點擊時再試。
    guard(`播放 ${track}`, () => deps.bgm.play(track), () => {
      if (mine !== attempt) return;
      playing = null;
      stopTimer();
    });
  };

  const schedule = (): void => {
    if (timer !== null || playing === null) return;
    if (playing === wanted() && step === BGM_STEPS) return;
    timer = { handle: deps.setTimer(tick, BGM_FADE_STEP_MS) };
  };
  /** 換曲時先把舊曲淡到無聲才換，兩首不會重疊。 */
  function tick(): void {
    timer = null;
    const track = wanted();
    if (track === null || playing === null) return;
    if (playing === track) {
      step = Math.min(BGM_STEPS, step + 1);
      writeVolume();
    } else {
      step = Math.max(0, step - 1);
      writeVolume();
      if (step === 0) begin(track);
    }
    schedule();
  }

  const update = (): void => {
    const track = wanted();
    if (track === null) {
      stopTimer();
      attempt++;
      step = 0;
      if (playing === null) return;
      playing = null;
      guard('暫停配樂', () => deps.bgm.pause());
      return;
    }
    if (playing === null) begin(track);
    schedule();
  };

  const cancelCat = (): void => {
    if (waitingCat !== null) deps.clearTimer(waitingCat.timer);
    waitingCat = null;
  };
  const stopSfx = (): void => {
    prop = { from: 0, until: 0 };
    guard('停止音效', () => deps.sfx.stop());
  };
  /** 停掉正在播與等著播的。 */
  const silence = (): void => {
    cancelCat();
    stopSfx();
  };
  /** 同時只播一個：先停掉上一個。 */
  const sound = (id: SfxId): void => {
    lastPlayed = id;
    stopSfx();
    guard(`播放 ${id}`, () => deps.sfx.play(id, SFX_VOLUME));
  };
  const playCat = (cue: CatCue, roaming = false): void => {
    if (!loaded || !settings.sfx || !(roaming ? unlocked && !interrupted : audible())) return;
    const { epochMs } = deps.readNow();
    if (lastCatAt !== null && epochMs >= lastCatAt && epochMs - lastCatAt < CAT_SFX_COOLDOWN_MS) return;
    cancelCat();
    if (!roaming && epochMs >= prop.from && epochMs < prop.until) {
      waitingCat = {
        cue,
        timer: deps.setTimer(() => {
          waitingCat = null;
          playCat(cue);
        }, prop.until - epochMs),
      };
      return;
    }
    lastCatAt = epochMs;
    if (cue === 'pleased') {
      sound(purrNext ? 'sfx_cat_content_purr' : 'sfx_cat_happy_meow');
      purrNext = !purrNext;
    } else sound(cue);
  };

  const notify = (): void => {
    for (const listener of [...listeners]) listener(settings);
  };

  const load = async (mine: number): Promise<void> => {
    let text: string | null = null;
    try {
      text = await deps.kv.getItem(AUDIO_SETTINGS_KEY);
    } catch (e) {
      log(`audio: 讀取設定失敗（${errorText(e)}）`);
    }
    if (mine !== run) return;
    settings = { ...parseAudioSettings(text), ...touched };
    loaded = true;
    notify();
    update();
  };

  return {
    start: () => {
      const mine = ++run;
      running = true;
      foreground = deps.appState.currentState === 'active';
      // 先訂閱日夜，回前景時才會先換好曲目再淡入。
      const unwatch = watchDayNight({ now: deps.readNow, appState: deps.appState, setTimer: deps.setTimer, clearTimer: deps.clearTimer }, (value) => {
        night = value;
        update();
      });
      const sub = deps.appState.addEventListener('change', (state) => {
        const next = state === 'active';
        if (next === foreground) return;
        foreground = next;
        if (next) interrupted = otherMusic = false;
        // 手動放養會立刻回到桌面，讓很短的貓門聲播完。
        else if (lastPlayed === 'sfx_cat_door_open') cancelCat();
        else silence();
        update();
      });
      void load(mine);
      return () => {
        if (mine !== run) return;
        run++;
        running = false;
        unwatch();
        sub.remove();
        silence();
        update();
      };
    },
    getSettings: () => settings,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setEnabled: (channel, value) => {
      touched = { ...touched, [channel]: value };
      settings = { ...settings, [channel]: value };
      if (channel === 'sfx' && !value) silence();
      notify();
      update();
      const mine = run;
      // 依序寫入，最後一次撥動的值留下；尚未讀到存檔時先讀，避免蓋掉另一個開關。
      const job = writing.then(async () => {
        const base = loaded || mine !== run ? settings : { ...parseAudioSettings(await deps.kv.getItem(AUDIO_SETTINGS_KEY)), ...touched };
        await deps.kv.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(base));
      }).catch((e: unknown) => log(`audio: 儲存設定失敗（${errorText(e)}）`));
      writing = job;
      return job;
    },
    playSfx: (id) => {
      if (!loaded || !settings.sfx || !audible()) return;
      const { epochMs } = deps.readNow();
      const last = lastSfx.get(id);
      if (last !== undefined && epochMs >= last && epochMs - last < SFX_REPEAT_MS) return;
      lastSfx.set(id, epochMs);
      sound(id);
      prop = { from: epochMs, until: epochMs + PROP_SFX_MS[id] };
    },
    playCat,
    unlock: () => {
      unlocked = true;
      update();
    },
    setOtherMusic: (value) => {
      otherMusic = value;
      update();
    },
    setInterrupted: (value) => {
      interrupted = value;
      if (value) silence();
      update();
    },
  };
}
