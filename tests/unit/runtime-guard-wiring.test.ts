/**
 * 護欄接線證據（SHINUAN-TEST-RUNTIME-GUARD-01，Issue #147）。
 * 以子行程呼叫 Vitest 程式化 API，沿用根目錄 vitest.config.ts（含 setupFiles），僅覆寫 include 指向
 * tests/fixtures/runtime-guard/ 下的探針檔；其路徑刻意含 `packages/game-core/test/`，
 * 證明 setupFiles 對 game-core 測試檔實際啟用護欄、對其他路徑不啟用。不新增或修改 packages/game-core/test/ 任何檔案。
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(__dirname, '..', '..');

const runnerScript = `
import { startVitest } from 'vitest/node';
const vitest = await startVitest('test', [], {
  run: true,
  watch: false,
  reporters: [],
  include: ['tests/fixtures/runtime-guard/**/*.probe.ts'],
  coverage: { enabled: false },
  // D5：子行程限單一 worker、不做檔案併行，降低與全量併行 worker 的 CPU 競爭；探針與斷言不變。
  maxWorkers: 1,
  minWorkers: 1,
  fileParallelism: false,
});
if (vitest === undefined) { console.log(JSON.stringify({ error: 'startVitest returned undefined' })); process.exit(0); }
const out = vitest.state.getFiles().map((f) => ({
  file: f.filepath.replaceAll(String.fromCharCode(92), '/'),
  state: f.result?.state,
  error: f.result?.errors?.[0]?.message,
  tests: f.tasks.map((t) => ({ name: t.name, state: t.result?.state, error: t.result?.errors?.[0]?.message })),
}));
console.log('RESULT:' + JSON.stringify(out));
await vitest.close();
process.exit(0);
`;

interface FileResult {
  readonly file: string;
  readonly state?: string;
  readonly error?: string;
  readonly tests: readonly { readonly name: string; readonly state?: string; readonly error?: string }[];
}

function runProbes(): FileResult[] {
  const proc = spawnSync(process.execPath, ['--input-type=module', '-'], {
    cwd: repoRoot,
    input: runnerScript,
    encoding: 'utf8',
    timeout: 90_000,
  });
  const line = proc.stdout.split('\n').find((l) => l.startsWith('RESULT:'));
  if (line === undefined) {
    throw new Error(`子行程未回報結果：status=${String(proc.status)} stdout=${proc.stdout} stderr=${proc.stderr}`);
  }
  return JSON.parse(line.slice('RESULT:'.length)) as FileResult[];
}

describe('runtime-guard：setupFiles 接線（子行程實測）', () => {
  const results = runProbes();

  it('game-core 測試路徑的探針檔：護欄已啟用（Date.now / Math.random / new Date() 被攔截）', () => {
    const file = results.find((r) => r.file.endsWith('/packages/game-core/test/armed.probe.ts'));
    expect(file, 'game-core 探針檔未被執行').toBeDefined();
    expect(file?.error).toBeUndefined();
    expect(file?.tests.length).toBe(1);
    expect(file?.tests[0]?.state, file?.tests[0]?.error).toBe('pass');
  });

  it('非 game-core 路徑的探針檔：護欄未安裝（呼叫不被攔截）', () => {
    const file = results.find((r) => r.file.endsWith('/packages/other/test/unarmed.probe.ts'));
    expect(file, '非 game-core 探針檔未被執行').toBeDefined();
    expect(file?.error).toBeUndefined();
    expect(file?.tests.length).toBe(1);
    expect(file?.tests[0]?.state, file?.tests[0]?.error).toBe('pass');
  });
}, 120_000);
