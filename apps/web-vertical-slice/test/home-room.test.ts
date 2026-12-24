/** 網頁首頁引用的房間素材須與 @shinuan/pet-session 一致（#350），且樣式表不得另寫房間座標。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOME_BACKGROUND_PATHS, HOME_FURNITURE, HOME_PROPS, propImagePath } from '@shinuan/pet-session';

const app = join(import.meta.dirname, '..');
const repoRoot = join(app, '..', '..');
const uiSource = readFileSync(join(app, 'src', 'screens', 'screens.tsx'), 'utf8');
const css = readFileSync(join(app, 'src', 'styles', 'app.css'), 'utf8');

describe('網頁首頁房間', () => {
  it('screens.tsx 引用的背景、家具與道具路徑與共用資料一致且檔案存在', () => {
    const expected: Record<string, string> = {
      homeBgDayUrl: HOME_BACKGROUND_PATHS.day,
      homeBgNightUrl: HOME_BACKGROUND_PATHS.night,
      ...Object.fromEntries(HOME_FURNITURE.map((f) => [f.id, f.path])),
      ...Object.fromEntries(HOME_PROPS.flatMap((p) => p.images.map((image) => [image, propImagePath(image)]))),
    };
    const imported = Object.fromEntries(
      [...uiSource.matchAll(/import (\w+) from '\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/(?:backgrounds|furniture|props)\/[^']+)\?url'/g)].map((m) => [m[1]!, m[2]!]),
    );
    expect(imported).toEqual(expected);
    for (const p of Object.values(expected)) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    expect(uiSource).toContain('src={sleeping ? homeBgNightUrl : homeBgDayUrl}');
  });

  it('房間圖層的樣式不含寫死的位置', () => {
    for (const selector of ['.home-layer', '.home-cat', '.home-cue']) {
      const body = css.split(`\n${selector} {`)[1]?.split('}')[0];
      expect(body, selector).toBeDefined();
      expect(body, selector).not.toMatch(/\b(?:left|right|top|bottom|inset|width|height)\s*:/);
    }
  });
});
