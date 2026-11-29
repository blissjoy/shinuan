/**
 * Game Core ports 層：外部注入介面（型別來源為 @shinuan/contracts）。
 * Game Core 必須平台無關，時間與隨機數一律經由注入的 Clock / RandomGenerator 取得。
 */
export type { Clock, GameRepository, RandomGenerator } from '@shinuan/contracts';
