/** SHINUAN-AUDIO-01：桌面放養的貓叫從橋接一路接到 App 的聲音控制。開發自測不等於獨立 QA 驗收。 */
import { expect, it, vi } from 'vitest';
import type { BehaviorBridgeHandlerDeps } from '../src/overlay/behavior-bridge-handler';

const handlers: BehaviorBridgeHandlerDeps[] = [];
vi.mock('../src/overlay/behavior-bridge-handler', () => ({
  createBehaviorBridgeHandler: (deps: BehaviorBridgeHandlerDeps) => {
    handlers.push(deps);
    return { handle: async () => null };
  },
}));
vi.mock('../src/overlay/overlay-bridge', () => ({
  getRnOverlayNative: () => ({ submitBehaviorDecision: () => undefined }),
  rnSubscribeBehaviorRequest: () => () => undefined,
}));
const { installRnBehaviorBridge } = await import('../src/overlay/behavior-bridge-install');
const { roamingSfx } = await import('../src/overlay/roaming-sfx');

it('App 進入點安裝的橋接會把貓叫交給聲音控制；還沒接上時不出錯', () => {
  installRnBehaviorBridge();
  expect(handlers).toHaveLength(1);
  expect(() => handlers[0]!.onCat!('sfx_cat_curious')).not.toThrow();
  const play = vi.fn();
  roamingSfx.connect(play);
  handlers[0]!.onCat!('sfx_cat_angry');
  expect(play.mock.calls).toEqual([['sfx_cat_angry']]);
});
