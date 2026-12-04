// SHINUAN-VS-CORE-01｜FIXTURE-CORE 與 local-sandbox 逐胎對照整合測試（E6；AC-3）。
// 在同一行程以程序內傳輸層呼叫 local-sandbox 既有 API（不啟動網路服務、不修改 local-sandbox），
// 以相同 seed 逐胎比對配對預覽與一胎資料。設定環境變數 VS_CORE_WRITE_TABLE=<路徑> 時，另輸出對照表（Markdown）。

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdoptionLitter, PairingPreviewProbability } from '../../packages/contracts/src/index';
import { loadGameConfig } from '../../packages/config-loader/src/index';
import { createSandboxHandler } from '../../apps/local-sandbox/src/api';
import {
  inProcessFetch,
  startInProcessServer,
  type InProcessServer,
} from '../../apps/local-sandbox/test/support/in-process-http';
import type { FixtureCore } from '../../packages/adoption-flow/src/index';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FIXED_NOW = Date.UTC(2026, 11, 4, 4, 0, 0);
const FIXTURE_PATH = fileURLToPath(new URL('../../packages/adoption-flow/fixtures/fixture-core.v1.json', import.meta.url));
const HEAVY_TIMEOUT = 120_000;

let server: InProcessServer;
let fixture: FixtureCore;

beforeAll(async () => {
  fixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as FixtureCore;
  const loaded = await loadGameConfig({ contentDir: `${REPO_ROOT}content`, allowFallback: false, includePresetParents: true });
  if (!loaded.ok) throw new Error('content/ config failed validation');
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

const pct = (p: PairingPreviewProbability): string =>
  p.sameFamily ? `同色系 像雙親${p.likeBothPct}%／驚喜${p.surprisePct}%` : `像爸${p.likeFatherPct}%／像媽${p.likeMotherPct}%／驚喜${p.surprisePct}%`;

describe('FIXTURE-CORE 與 local-sandbox 逐胎一致（相同 seed）', () => {
  it(
    '20 組 seed：配對預覽與一胎資料逐胎相同，且 sandbox 可領養夾具中的小貓',
    async () => {
      expect(fixture.entries).toHaveLength(20);
      const rows: string[] = [];
      for (const entry of fixture.entries) {
        const reset = await post('/api/litter/reset', {});
        expect(reset.status).toBe(200);

        const preview = await post('/api/pairing/preview', {
          fatherParentId: entry.fatherParentId,
          motherParentId: entry.motherParentId,
        });
        expect(preview.status).toBe(200);
        expect(preview.json['probability']).toEqual(entry.pairingPreview);

        const generated = await post('/api/litter/generate', {
          fatherParentId: entry.fatherParentId,
          motherParentId: entry.motherParentId,
          litterSeed: entry.seed,
        });
        expect(generated.status).toBe(200);
        const litter = generated.json['litter'] as AdoptionLitter;
        expect(litter).toEqual(entry.litter);
        expect(litter.litterSeed).toBe(entry.seed);
        expect(litter.kittens.map((k) => k.kittenId)).toEqual(entry.litter.kittens.map((k) => k.kittenId));

        // 夾具內之小貓可被 sandbox 領養（確認同一組 game-core 規則接受該 kittenId）
        const adopt = await post('/api/litter/adopt', { kittenIds: [entry.litter.kittens[0]?.kittenId] });
        expect(adopt.status).toBe(200);
        expect(adopt.json['unadoptedSiblingCount']).toBe(entry.litter.litterSize - 1);

        const warningCount = entry.kittenWarnings.reduce((n, k) => n + k.warnings.length, 0);
        const first = entry.litter.kittens[0];
        rows.push(
          `| ${entry.seed} | ${entry.litter.litterSize} | ${litter.kittens.length} | ${pct(entry.pairingPreview)} | ${warningCount} | ${first?.kittenId ?? ''} | 一致 |`,
        );
      }

      const tablePath = process.env['VS_CORE_WRITE_TABLE'];
      if (tablePath) {
        const header = [
          '# FIXTURE-CORE 與 local-sandbox 對照表（SHINUAN-VS-CORE-01）',
          '',
          '| seed | 夾具胎數 | sandbox 胎數 | 配對預覽 | 暫代警告數（夾具） | 第 1 隻 kittenId | 逐胎比對 |',
          '| --- | ---: | ---: | --- | ---: | --- | --- |',
        ];
        mkdirSync(dirname(tablePath), { recursive: true });
        writeFileSync(tablePath, `${[...header, ...rows].join('\n')}\n`, 'utf8');
      }
      expect(rows).toHaveLength(20);
    },
    HEAVY_TIMEOUT,
  );

  it('負向：sandbox 與夾具對不同 seed 不會相等（確認比對具鑑別力）', async () => {
    const a = fixture.entries[0]!;
    const b = fixture.entries[1]!;
    await post('/api/litter/reset', {});
    const generated = await post('/api/litter/generate', {
      fatherParentId: a.fatherParentId,
      motherParentId: a.motherParentId,
      litterSeed: b.seed,
    });
    expect(generated.json['litter']).toEqual(b.litter);
    expect(generated.json['litter']).not.toEqual(a.litter);
  });
});
