const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * pnpm 隔離式安裝的實際檔案位於工作區根目錄的 node_modules/.pnpm，
 * 在本 App 目錄之外，故只將工作區根目錄的 node_modules 加入 watchFolders
 * （Metro 要求 symlink 目標須在其內），不監看整個工作區，以縮小索引範圍。
 *
 * 另以 resolver.blockList 明確排除 docs/PO-step-by-step（AGENTS.md §1.1：
 * 自動掃描必須排除該目錄），即使在主 checkout 執行 Metro 也不會索引該目錄。
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [path.resolve(__dirname, '../../node_modules')],
  resolver: {
    blockList: [/[\\/]docs[\\/]PO-step-by-step([\\/].*)?$/],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
