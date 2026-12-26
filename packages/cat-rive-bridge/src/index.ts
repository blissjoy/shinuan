/**
 * @shinuan/cat-rive-bridge — Phase B Rive 橋接契約套件（SHINUAN-B2-01a）。
 *
 * 本入口僅匯出零平台 I/O 之純 TypeScript 模組（React Native／Web／Node 共用）；
 * 禁止於本入口及其相依模組使用 `fs`、`path`、`process`、`window`、`document`。
 * Node 端 manifest 讀取與計畫輸出另見 `@shinuan/cat-rive-bridge/node`。
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.2、§3.1、§3.2、§4、§5。
 */

export * from './constants';
export * from './state-machine';
export * from './iron-laws';
export * from './rive-pack';
export * from './touch';
export * from './life-motion';
export * from './smooth-stance';
export * from './side-walk';
