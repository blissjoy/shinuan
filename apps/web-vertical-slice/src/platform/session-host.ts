/** 本頁唯一的 Game Session 持有者與生命週期（#338；建立函式與手機共用）。 */
import { createSessionHost, createSessionLifecycle, type SessionHost, type SessionLifecycle } from '@shinuan/pet-session';
import { logGameSession } from '../debug/vs-debug';

export const sessionHost: SessionHost = createSessionHost(logGameSession);
export const sessionLifecycle: SessionLifecycle = createSessionLifecycle(sessionHost);
