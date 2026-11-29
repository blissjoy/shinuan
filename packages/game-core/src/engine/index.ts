/**
 * Game Core engine 層：確定性 PRNG、毛色微調、相容性修正與 GeneticsEngine（S1-03）。
 * Game Core 必須平台無關，時間與隨機數一律經由注入的 Clock / RandomGenerator 取得。
 */
export * from './prng';
export * from './color-params';
export * from './appearance-compatibility';
export * from './genetics-engine';
