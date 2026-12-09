const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * Metro 策略（SHINUAN-VS-ANDROID-01 Stage 1）：
 * 1. pnpm 隔離式安裝的實際檔案位於工作區根目錄的 node_modules/.pnpm，在本 App 目錄之外，
 *    故將工作區根目錄的 node_modules 加入 watchFolders（Metro 要求 symlink 目標須在其內）。
 * 2. `@shinuan/adoption-flow` 以 workspace 連結指向 packages/adoption-flow（src/index.ts，exports 指向 .ts），
 *    其原始碼以相對路徑引用 packages/game-core、packages/contracts，且 FIXTURE-CORE
 *    （packages/adoption-flow/fixtures/fixture-core.v1.json）與 content/ui/ui-tokens.v1.json 以相對路徑 import，
 *    因此只將「packages」與「content」兩個目錄加入 watchFolders，不監看整個工作區
 *    （不含 docs，也不含其他 apps），以縮小索引範圍。
 * 3. resolver.blockList 明確排除 docs/PO-step-by-step（AGENTS.md §1.1：自動掃描必須排除該目錄）。
 *    本檔沿用 spike 的排除規則，不額外新增其他規則。
 * 4. resolver.nodeModulesPaths 加入本 App 的 node_modules：packages/ 下被 Babel 轉譯的來源檔
 *    （如 packages/adoption-flow/src/schema.ts）會 require `@babel/runtime/helpers/*`，
 *    但該套件只安裝於 apps/android-vertical-slice/node_modules，packages/ 向上層層查找
 *    （僅到工作區根 node_modules）找不到，導致 bundle 失敗；故明確指向本 App 的 node_modules。
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const workspaceRoot = path.resolve(__dirname, '../..');

// Stage 2 C1：`.riv`（assets/rive/）以 Metro asset 載入，故 watchFolders 加入工作區 assets 目錄，
// 並於 resolver.assetExts 加入 'riv'（展開預設值，不覆蓋）。
const defaultConfig = getDefaultConfig(__dirname);

const config = {
  watchFolders: [
    path.resolve(workspaceRoot, 'node_modules'),
    path.resolve(workspaceRoot, 'packages'),
    path.resolve(workspaceRoot, 'content'),
    path.resolve(workspaceRoot, 'assets'),
  ],
  resolver: {
    assetExts: [...defaultConfig.resolver.assetExts, 'riv'],
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    blockList: [/[\\/]docs[\\/]PO-step-by-step([\\/].*)?$/],
  },
};

module.exports = mergeConfig(defaultConfig, config);
