/** PRD §8.D.1：兩端日記入口都在狀態面板，內容用同一份文案，離開領養才清空。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe.each(['web-vertical-slice', 'android-vertical-slice'])('貓咪日記：%s', (app) => {
  const read = (file: string): string => readFileSync(join(import.meta.dirname, '..', '..', app, 'src', file), 'utf8');

  it('入口在狀態面板，展開後才看得到', () => {
    const bar = read('screens/home-status-bar.tsx');
    expect(bar).toMatch(/\{traits\}<\/(p|Text)>\}\n\s+\{props\.diary\}/);
    expect(read('App.tsx')).toContain('diary={<HomeDiary diary={diary} kittenId={flow.adopted.kitten.kitten.kittenId} />}');
  });

  it('文字與保存天數都取自共用套件', () => {
    const src = read('screens/home-diary.tsx');
    for (const part of ['DIARY_LABELS.title', 'DIARY_LABELS.empty', 'DIARY_LABELS.keep', 'DIARY_LABELS.close', 'DIARY_KEEP_DAYS.map', 'diary.subscribe(load)']) expect(src).toContain(part);
    expect(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it('離開領養時清空', () => expect(read('App.tsx')).toMatch(/if \(previousId !== null\) (?:\{[^}]*)?void petCare\.forget\(\);/));
});
