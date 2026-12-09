/**
 * Linking 訂閱（含冷啟動 initial URL）；與純解析分檔，使 deeplink.ts 可在 Node 測試。
 * 回傳取消訂閱函式。
 */

import { Linking } from 'react-native';
import { logEvent, parseDeepLink, type ParsedDeepLink } from './deeplink';

export function subscribeDeepLinks(handler: (cmd: ParsedDeepLink) => void): () => void {
  const dispatch = (url: string): void => {
    const parsed = parseDeepLink(url);
    if (!parsed) {
      logEvent('DEEPLINK_IGNORED', { url });
      return;
    }
    logEvent('DEEPLINK', parsed);
    handler(parsed);
  };
  const sub = Linking.addEventListener('url', (e) => dispatch(e.url));
  void Linking.getInitialURL().then((u) => {
    if (u) dispatch(u);
  });
  return () => sub.remove();
}
