/**
 * @shinuan/adoption-flow — Adoption→Home 共用流程狀態層與資料來源介面（SHINUAN-VS-CORE-01）。
 *
 * 本入口只匯出零平台 I/O 之純 TypeScript（可供 React Native／瀏覽器／Node 共用）；
 * 夾具產生器（需讀檔）另見 `@shinuan/adoption-flow/node`。
 */
export * from './types';
export * from './schema';
export * from './stable-json';
export * from './staleness';
export * from './fixture-source';
export * from './flow';
export * from './ports';
export * from './parent-appearance';
export * from './live-source';
export * from './session';
export * from './hub';

export const ADOPTION_FLOW_PACKAGE_NAME = '@shinuan/adoption-flow' as const;
