// SHINUAN-ADOPT-LIVE-01（#212）｜CORE-SIM 執行期資料來源與 local-sandbox 逐胎對照整合測試（AC-2）。
// 做法比照 tests/integration/fixture-core-vs-sandbox.test.ts：同一行程以程序內傳輸層呼叫 local-sandbox 既有 API
// （不啟動網路服務、不修改 local-sandbox），每組之間呼叫 /api/litter/reset。
// 選 30 組配對（同品種 15 組＋跨品種 15 組，依固定間隔自全部配對中挑選），把 live 的一胎還原成 AdoptionLitter 形狀後比對。

import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdoptionLitter, PresetParentCat, ValidatedGameConfig } from '../../packages/contracts/src/index';
import { loadGameConfig } from '../../packages/config-loader/src/index';
import { createSandboxHandler } from '../../apps/local-sandbox/src/api';
import {
  inProcessFetch,
  startInProcessServer,
  type InProcessServer,
} from '../../apps/local-sandbox/test/support/in-process-http';
import { createLiveDataSource, type LitterView, type ParentPairView } from '../../packages/adoption-flow/src/index';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FIXED_NOW = Date.UTC(2026, 11, 4, 4, 0, 0);
const HEAVY_TIMEOUT = 120_000;
const PER_GROUP = 15;

let server: InProcessServer;
let config: ValidatedGameConfig;

beforeAll(async () => {
  const loaded = await loadGameConfig({ contentDir: `${REPO_ROOT}content`, allowFallback: false, includePresetParents: true });
  if (!loaded.ok) throw new Error('content/ config failed validation');
  config = loaded.config;
  server = startInProcessServer(
    createSandboxHandler({ config: loaded.config, configSource: loaded.source, now: () => FIXED_NOW, timezoneOffsetMinutes: () => 480 }),
  );
}, HEAVY_TIMEOUT);

afterAll(async () => {
  await server.close();
});

async function post(path: string, body: unknown): Promise<{ status: number; json: Record<string, any> }> {
  const response = await inProcessFetch(`${server.baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json()) as Record<string, any> };
}

/** 依固定間隔取 n 筆（確定性、分散於整個清單）。 */
function spread<T>(items: readonly T[], n: number): T[] {
  if (items.length <= n) return [...items];
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)] as T);
}

/** 把 live 的 LitterView 還原成 game-core `AdoptionLitter` 形狀（去掉 dataSource 與暫代警告）。 */
function toAdoptionLitter(view: LitterView): AdoptionLitter {
  return {
    litterSeed: view.litterSeed,
    litterSize: view.litterSize,
    fatherParentId: view.fatherParentId,
    motherParentId: view.motherParentId,
    kittens: view.kittens.map((k) => k.kitten),
  };
}

describe('CORE-SIM 與 local-sandbox 逐胎一致（AC-2）', () => {
  it(
    '30 組配對（含 15 組跨品種）：一胎與 /api/litter/generate 的 litter 深度相等，機率與 /api/pairing/preview 深度相等',
    async () => {
      const live = createLiveDataSource({
        config,
        collectWarnings: () => [],
        seedProvider: {
          next: () => {
            throw new Error('seedProvider must not be called when litterSeed is given');
          },
        },
      });
      const byId = new Map<string, PresetParentCat>((config.presetParents?.parents ?? []).map((p) => [p.parentId, p]));
      const breedOf = (id: string): string => byId.get(id)?.breedId ?? '';
      const all = live.listParentPairs();
      const isCross = (p: ParentPairView): boolean => breedOf(p.fatherParentId) !== breedOf(p.motherParentId);
      const selected = [...spread(all.filter((p) => !isCross(p)), PER_GROUP), ...spread(all.filter(isCross), PER_GROUP)];
      expect(selected.length).toBeGreaterThanOrEqual(30);
      expect(selected.filter(isCross).length).toBeGreaterThanOrEqual(10);

      for (const [i, pair] of selected.entries()) {
        const seed = `live-vs-sandbox-${String(i + 1).padStart(3, '0')}`;
        const label = `${pair.fatherParentId} x ${pair.motherParentId} @ ${seed}`;
        const reset = await post('/api/litter/reset', {});
        expect(reset.status, label).toBe(200);

        const preview = await post('/api/pairing/preview', {
          fatherParentId: pair.fatherParentId,
          motherParentId: pair.motherParentId,
        });
        expect(preview.status, label).toBe(200);
        const livePreview = live.getPairingPreview(pair.fatherParentId, pair.motherParentId);
        expect(livePreview.ok, label).toBe(true);
        if (livePreview.ok) expect(livePreview.value.probability, label).toEqual(preview.json['probability']);

        const generated = await post('/api/litter/generate', {
          fatherParentId: pair.fatherParentId,
          motherParentId: pair.motherParentId,
          litterSeed: seed,
        });
        expect(generated.status, label).toBe(200);
        const liveLitter = live.getLitter(pair.fatherParentId, pair.motherParentId, seed);
        expect(liveLitter.ok, label).toBe(true);
        if (liveLitter.ok) expect(toAdoptionLitter(liveLitter.value), label).toEqual(generated.json['litter']);
      }
    },
    HEAVY_TIMEOUT,
  );
});
