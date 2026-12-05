const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * pnpm 隔離式安裝的實際檔案位於工作區根目錄的 node_modules/.pnpm，
 * 在本 App 目錄之外，故將工作區根目錄加入 watchFolders（Metro 要求 symlink 目標須在其內）。
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [path.resolve(__dirname, '../..')],
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
