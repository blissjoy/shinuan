/** #338：頁面可見狀態轉成前景／背景事件。 */
import { describe, expect, it } from 'vitest';
import { createPageAppState } from '../src/platform/page-app-state';

describe('createPageAppState', () => {
  it('隱藏＝background、可見＝active；只有從返回快取恢復才另外通知；移除後不再通知', () => {
    const vis = new Set<() => void>();
    const show = new Set<(e: { persisted: boolean }) => void>();
    const doc = { visibilityState: 'visible', addEventListener: (_: string, f: () => void) => void vis.add(f), removeEventListener: (_: string, f: () => void) => void vis.delete(f) };
    const win = {
      addEventListener: (_: string, f: (e: { persisted: boolean }) => void) => void show.add(f),
      removeEventListener: (_: string, f: (e: { persisted: boolean }) => void) => void show.delete(f),
    };
    const app = createPageAppState(doc, win);
    const got: string[] = [];
    const sub = app.addEventListener('change', (s) => got.push(s));
    expect(app.currentState).toBe('active');
    doc.visibilityState = 'hidden';
    vis.forEach((f) => f());
    doc.visibilityState = 'visible';
    vis.forEach((f) => f());
    show.forEach((f) => f({ persisted: false }));
    show.forEach((f) => f({ persisted: true }));
    expect(got).toEqual(['background', 'active', 'active']);
    sub.remove();
    expect(vis.size + show.size).toBe(0);
  });
});
