/** App 內唯一的 Game Session 持有者與生命週期（模組層：畫面卸載重開仍是同一個；懸浮窗橋接與畫面共用）。 */
import { createSessionHost, createSessionLifecycle, type SessionHost, type SessionLifecycle } from '@shinuan/pet-session';
import { logEvent } from '../debug/deeplink';

export const sessionHost: SessionHost = createSessionHost((message) => logEvent('SESSION_HOST', { message }));
export const sessionLifecycle: SessionLifecycle = createSessionLifecycle(sessionHost);
