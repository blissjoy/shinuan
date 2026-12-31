/**
 * 桌面放養時的貓叫（SHINUAN-AUDIO-01）：橋接安裝在模組層，App 的聲音控制在畫面啟動後才有，由這裡轉交。
 * App 還沒開過畫面時不出聲；畫面關掉、貓還在桌面時沿用最後一份。
 */
import type { CatCue } from '@shinuan/pet-session';

let play: ((cue: CatCue) => void) | null = null;

export const roamingSfx = {
  connect: (fn: (cue: CatCue) => void): void => {
    play = fn;
  },
  play: (cue: CatCue): void => play?.(cue),
};
