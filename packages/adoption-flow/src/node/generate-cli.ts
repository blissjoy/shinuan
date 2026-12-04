/**
 * `pnpm fixture:core`：重新產生 `packages/adoption-flow/fixtures/fixture-core.v1.json`。
 * 更新後的差異須於 PR 說明並交 PO 核准（E5）。
 */
import { FIXTURE_ABSOLUTE_PATH, FIXTURE_RELATIVE_PATH, regenerateFixtureCoreText, writeFixtureCoreFile } from './generate';

const text = await regenerateFixtureCoreText();
writeFixtureCoreFile(text);
console.log(`FIXTURE-CORE written: ${FIXTURE_RELATIVE_PATH} (${text.length} chars)`);
console.log(`  absolute: ${FIXTURE_ABSOLUTE_PATH}`);
