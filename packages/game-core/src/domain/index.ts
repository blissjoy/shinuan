/**
 * Game Core domain 層：GeneticsEngine 版本常數、機率門檻與對外型別（S1-03）。
 * Game Core 必須平台無關，時間與隨機數一律經由注入的 Clock / RandomGenerator 取得。
 */
export * from './genetics-constants';
export * from './genetics-types';
export * from './individual-genetics-constants';
