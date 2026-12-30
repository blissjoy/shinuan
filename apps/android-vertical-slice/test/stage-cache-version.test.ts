/** 原生合成程式改變時提醒調高 COMPOSE_CODE_VERSION，否則更新後會繼續沿用舊圖。 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { COMPOSE_CODE_VERSION } from '../src/compose/stage-cache-store';

const JAVA = join(import.meta.dirname, '..', 'nitro-png-codec', 'src', 'main', 'java', 'com');
const COMPOSITOR = join(JAVA, 'shinuan', 'pngcodec', 'compositor');
const BRIDGE = join(JAVA, 'margelo', 'nitro', 'shinuan', 'pngcodec');

/** 目前版本對應的合成原始碼摘要。 */
const RECORDED = { version: 1, digest: 'b0d6cc07455de31a' };

it('合成原始碼與記錄的版本一致', () => {
  const files = [
    ...readdirSync(COMPOSITOR).filter((f) => f.endsWith('.kt')).sort().map((f) => join(COMPOSITOR, f)),
    ...['ComposeBridge.kt', 'FaceLineFiles.kt'].map((f) => join(BRIDGE, f)),
  ];
  const hash = createHash('sha256');
  for (const f of files) hash.update(f.slice(JAVA.length).replaceAll('\\', '/')).update('\n').update(readFileSync(f, 'utf8').replaceAll('\r\n', '\n'));
  expect(
    { version: COMPOSE_CODE_VERSION, digest: hash.digest('hex').slice(0, 16) },
    '合成原始碼已改變：輸出的圖若有不同，先把 COMPOSE_CODE_VERSION 加一，再更新這裡的記錄；輸出相同則只更新摘要。',
  ).toEqual(RECORDED);
});
