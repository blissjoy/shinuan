import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertAudioManifest } from '../../scripts/art-pipeline/verify-all.mjs';

function fixture() {
  const read = (path: string) => JSON.parse(readFileSync(resolve(__dirname, '../../assets', path), 'utf8'));
  return { audio: read('audio/manifest.json'), registry: read('registry/audio.registry.json') };
}

describe('#418 音訊清冊與登錄冊', () => {
  it('15 筆逐一對應，程式合成不宣稱有音訊模型逐字提示詞', () => {
    const { audio, registry } = fixture();
    expect(audio.assets).toHaveLength(15);
    expect(() => assertAudioManifest(audio, registry)).not.toThrow();
    for (const asset of registry.assets) {
      expect(asset.source.prompt.state).toBe('na');
      expect(asset.source.prompt.reason).toContain('SOURCE.md');
    }
  });

  it('拒絕空清冊或不同版本', () => {
    const { audio, registry } = fixture();
    expect(() => assertAudioManifest({ ...audio, assets: [] }, registry)).toThrow('格式錯誤');
    expect(() => assertAudioManifest({ ...audio, schemaVersion: 2 }, registry)).toThrow('格式錯誤');
  });

  it('拒絕重複變體、缺少登錄與反向斷鏈', () => {
    const { audio, registry } = fixture();
    const rows = audio.assets;
    expect(() => assertAudioManifest({ ...audio, assets: [...rows, rows[0]] }, registry)).toThrow('重複');
    expect(() => assertAudioManifest(audio, { ...registry, assets: registry.assets.slice(1) })).toThrow('尚未登錄');
    expect(() => assertAudioManifest({ ...audio, assets: rows.slice(1) }, registry)).toThrow('不一致');
  });

  it.each([
    ['variant', 0], ['revision', 1.5], ['file', '../wrong.wav'], ['sampleRate', 8000],
    ['channels', 0], ['samplesPerChannel', -1], ['loop', 'false'],
  ] as const)('拒絕無效的 %s', (field, value) => {
    const { audio, registry } = fixture();
    audio.assets[0][field] = value;
    expect(() => assertAudioManifest(audio, registry)).toThrow('無效');
  });

  it.each(['sha256', 'license', 'version', 'file', 'runtimeRef'])('拒絕兩份紀錄的 %s 不符', field => {
    const { audio, registry } = fixture();
    const asset = registry.assets[0];
    if (field === 'version') asset.version++;
    else if (field === 'license') asset.license.status = 'provisional';
    else if (field === 'runtimeRef') asset.runtimeRef.manifest = 'assets/other.json';
    else asset.output[field] = 'mismatch';
    expect(() => assertAudioManifest(audio, registry)).toThrow('不一致');
  });
});
