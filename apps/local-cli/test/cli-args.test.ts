import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { CLI_HELP_LINES, createCliApp } from '../src/cli-app';
import { parseCliArgs } from '../src/index';

describe('@shinuan/local-cli 參數與說明', () => {
  it('parseCliArgs 解析 --script／--save-dir／--no-save／--start／--tz／--seed', () => {
    expect(parseCliArgs([])).toEqual({ script: null, saveDir: null, noSave: false, start: null, tz: null, seed: null });
    expect(
      parseCliArgs(['--script', 'a.txt', '--save-dir', 'D:/s', '--no-save', '--start', '2026-12-01T04:00:00Z', '--tz', '480', '--seed', 'x']),
    ).toEqual({ script: 'a.txt', saveDir: 'D:/s', noSave: true, start: Date.UTC(2026, 11, 1, 4), tz: 480, seed: 'x' });
    expect(parseCliArgs(['--start', '1700000000000']).start).toBe(1_700_000_000_000);
    for (const bad of [['--tz', '9999'], ['--start', 'not-a-date'], ['--script'], ['--unknown']]) {
      expect(() => parseCliArgs(bad), bad.join(' ')).toThrow();
    }
  });

  it('help 列出規格指令；空行與註解不輸出', async () => {
    const app = createCliApp({ config: BUILT_IN_DEFAULT_CONFIG, now: () => 0, timezoneOffsetMinutes: () => 480, repository: null, initialState: null });
    const help = await app.execute('help');
    expect(help.lines).toEqual(CLI_HELP_LINES);
    for (const command of ['adopt', 'status', 'feed', 'water', 'pet', 'play', 'poke', 'advance', 'pause', 'shop', 'inspect', 'buy', 'save', 'quit']) {
      expect(help.lines.some((line) => line.trimStart().startsWith(command) || line.includes(` ${command} `)), command).toBe(true);
    }
    expect((await app.execute('   ')).lines).toEqual([]);
    expect((await app.execute('# comment')).lines).toEqual([]);
  });
});
