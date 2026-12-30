/**
 * @shinuan/cat-compositor — Phase B 3 層動態預合成器（SHINUAN-B1-02）。
 *
 * 本入口僅匯出零平台 I/O 之純演算法（可供 React Native／瀏覽器／Node 共用）；
 * Node 母片載入器另見 `@shinuan/cat-compositor/node`。
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1、§2、§3.1。
 */

export * from './constants';
export * from './raster';
export * from './canonical-json';
export * from './sha256';
export * from './options';
export * from './asset-pool';
export * from './side-assets';
export * from './compositor';
export * from './warning-predictor';
export * from './side-preload';
export * from './side-load';
export * from './genetic-colors';
export * from './display-colors';
export * from './body-level';
export * from './widget-snapshot';
