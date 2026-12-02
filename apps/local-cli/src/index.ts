/**
 * shinuan local-cli 入口（SHINUAN-S4-02；Windows 終端機互動養貓 CLI）。
 *
 * 用法：
 *   pnpm cli                                 互動 REPL（輸入 help 查看指令）
 *   pnpm cli --script <檔案>                  非互動腳本模式（每行一個指令，# 開頭為註解）
 * 選項：
 *   --save-dir <資料夾>   存檔資料夾（預設：使用者家目錄/.shinuan/local-cli；可用 SHINUAN_CLI_SAVE_DIR 覆寫）
 *   --no-save             停用存檔讀寫
 *   --start <ms|ISO>      固定虛擬起始時間（腳本可重現；僅 advance 會推進時鐘）
 *   --tz <分鐘>           本地時區偏移（預設主機時區，台北 UTC+8 = 480）
 *   --seed <字串>         行為仲裁亂數種子
 */
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadGameConfig } from '@shinuan/config-loader';
import { JsonGameRepository } from '@shinuan/storage-json';
import { buildCliBanner } from './banner';
import { createCliApp, type CliApp } from './cli-app';

export interface CliArgs {
  readonly script: string | null;
  readonly saveDir: string | null;
  readonly noSave: boolean;
  readonly start: number | null;
  readonly tz: number | null;
  readonly seed: string | null;
}

/** 解析命令列參數（非法參數拋出 Error）。 */
export function parseCliArgs(argv: readonly string[]): CliArgs {
  let script: string | null = null;
  let saveDir: string | null = null;
  let noSave = false;
  let start: number | null = null;
  let tz: number | null = null;
  let seed: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const value = (): string => {
      const next = argv[i + 1];
      if (next === undefined) throw new Error(`${arg} 需要參數值。`);
      i += 1;
      return next;
    };
    switch (arg) {
      case '--script':
        script = value();
        break;
      case '--save-dir':
        saveDir = value();
        break;
      case '--no-save':
        noSave = true;
        break;
      case '--start': {
        const raw = value();
        const parsed = /^-?\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
        if (!Number.isFinite(parsed)) throw new Error('--start 必須為 Unix ms 或 ISO 時間字串。');
        start = parsed;
        break;
      }
      case '--tz': {
        const parsed = Number(value());
        if (!Number.isInteger(parsed) || Math.abs(parsed) > 1440) throw new Error('--tz 必須為 -1440～1440 之整數（分鐘）。');
        tz = parsed;
        break;
      }
      case '--seed':
        seed = value();
        break;
      default:
        throw new Error(`未知參數：${arg}`);
    }
  }
  return { script, saveDir, noSave, start, tz, seed };
}

async function runScript(app: CliApp, text: string, write: (line: string) => void): Promise<boolean> {
  let ok = true;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    write(`> ${line}`);
    const result = await app.execute(line);
    for (const out of result.lines) write(out);
    if (result.error) ok = false;
    if (result.quit) break;
  }
  return ok;
}

async function runRepl(app: CliApp): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: 'shinuan> ' });
  rl.prompt();
  for await (const line of rl) {
    const result = await app.execute(line);
    for (const out of result.lines) console.log(out);
    if (result.quit) break;
    rl.prompt();
  }
  rl.close();
}

export async function main(argv: readonly string[]): Promise<number> {
  const args = parseCliArgs(argv);
  const contentDir = fileURLToPath(new URL('../../../content', import.meta.url));
  const loaded = await loadGameConfig({ contentDir, allowFallback: true, includePresetParents: true });
  if (!loaded.ok) {
    console.error('shinuan local-cli: config failed validation and no fallback is available.');
    for (const e of loaded.errors) console.error(`  - ${e.file} ${e.path} [${e.code}] ${e.message}`);
    return 1;
  }
  const saveDir = args.noSave ? null : (args.saveDir ?? process.env['SHINUAN_CLI_SAVE_DIR'] ?? join(homedir(), '.shinuan', 'local-cli'));
  const repository = saveDir === null ? null : new JsonGameRepository({ directory: saveDir });
  const initialState = repository === null ? null : await repository.load();
  const fixedStart = args.start;
  const tz = args.tz ?? -new Date().getTimezoneOffset();
  const app = createCliApp({
    config: loaded.config,
    now: fixedStart === null ? () => Date.now() : () => fixedStart,
    timezoneOffsetMinutes: () => tz,
    repository,
    initialState,
    ...(args.seed === null ? {} : { rngSeed: args.seed }),
  });
  console.log(buildCliBanner());
  console.log(`設定來源：${loaded.source}｜存檔：${saveDir ?? '停用'}｜${initialState === null ? '尚無存檔，請先 adopt' : `已載入 ${initialState.pet.name}`}`);
  if (args.script !== null) {
    const text = await readFile(args.script, 'utf8');
    return (await runScript(app, text, (line) => console.log(line))) ? 0 : 1;
  }
  await runRepl(app);
  return 0;
}

const entryArg = process.argv[1];
const invokedDirectly =
  entryArg !== undefined && resolve(entryArg).toLowerCase() === resolve(fileURLToPath(import.meta.url)).toLowerCase();
if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error('shinuan local-cli:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    },
  );
}
