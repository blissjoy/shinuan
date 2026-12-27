import { describe, expect, it } from 'vitest';
import { applyOverrides, extractOverrides } from '../../scripts/art-registry/overrides.mjs';
import { sha256Hex } from '../../scripts/art-registry/fs-safe.mjs';

const raw = Buffer.from('raw');
const entry = () => ({
  assetId: 'poses:a',
  output: { file: 'assets/a.png', sha256: 'out' },
  source: { rawPath: 'p0', rawSha256: 's0', rawStage: 'cutout' },
  processing: { state: 'unknown', reason: 'generated' },
});

async function run(o: { outputSha256: string; fields: Record<string, unknown> }, id = 'poses:a') {
  const e = entry();
  const findings: string[] = [];
  await applyOverrides({ byCollection: { poses: [e] }, entries: { [id]: o }, findings, readRaw: async () => raw });
  return { e, findings };
}

describe('art-registry 人工覆寫', () => {
  it('套用白名單欄位且原圖雜湊相符時沒有 finding', async () => {
    const { e, findings } = await run({ outputSha256: 'out', fields: { 'source.rawPath': 'p1', 'source.rawSha256': sha256Hex(raw) } });
    expect(findings).toEqual([]);
    expect(e.source.rawPath).toBe('p1');
  });

  it('原圖雜湊不符、輸出換版、欄位不在白名單、條目不存在都記 finding', async () => {
    expect((await run({ outputSha256: 'out', fields: { 'source.rawPath': 'p1', 'source.rawSha256': 'bad' } })).findings).toHaveLength(1);
    const stale = await run({ outputSha256: 'old', fields: { 'source.rawPath': 'p1' } });
    expect(stale.findings).toHaveLength(1);
    expect(stale.e.source.rawPath).toBe('p0');
    expect((await run({ outputSha256: 'out', fields: { 'output.sha256': 'x' } })).findings).toHaveLength(1);
    expect((await run({ outputSha256: 'out', fields: {} }, 'poses:none')).findings).toHaveLength(1);
  });

  it('抽取時原圖三欄一組保存', async () => {
    const old = entry();
    old.source.rawPath = 'p1';
    const entries = await extractOverrides([{ doc: { kind: 'collection', assets: [entry()] }, rel: 'r' } as { doc: unknown }], async () => ({ assets: [old] }));
    expect(entries['poses:a']?.fields).toEqual({ 'source.rawPath': 'p1', 'source.rawSha256': 's0', 'source.rawStage': 'cutout' });
  });
});
