/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './src/App';
import { installRnBehaviorBridge } from './src/overlay/behavior-bridge-install';
import { name as appName } from './app.json';

// #325 PR-2c：懸浮窗行為橋接於 JS 載入時安裝一次，與畫面是否掛載無關。
installRnBehaviorBridge();
AppRegistry.registerComponent(appName, () => App);
