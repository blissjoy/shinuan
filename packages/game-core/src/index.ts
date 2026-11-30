/**
 * @shinuan/game-core
 *
 * 純 TypeScript、平台無關的遊戲核心入口。
 * 子目錄：domain（領域模型與常數）、engine（規則引擎）、ports（Clock / RandomGenerator 等注入介面）。
 * S1-03 起提供 GeneticsEngine（遺傳生成 6 步驟）與 mulberry32-v1 確定性 PRNG；
 * S1-04 起提供個體父母模式真實遺傳、配對毛色預覽、一胎 3～5 隻領養與 R1／帳號名額純函式。
 */
export * from './domain/index';
export * from './engine/index';
export * from './ports/index';
// S3-02 存檔純邏輯：validateGameState／migrateGameState（v1 -> v2）／序列化（零 I/O）
export * from './save/index';

export const GAME_CORE_PACKAGE_NAME = '@shinuan/game-core' as const;
