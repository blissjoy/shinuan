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

  it('日記按天收合，預設只展開今天；點視窗外面關閉', () => {
    const src = read('screens/home-diary.tsx');
    for (const part of ['toggled[day.key] ?? day.today', 'expanded && day.summary !== null']) expect(src).toContain(part);
    expect(src).toContain(app === 'web-vertical-slice' ? 'aria-expanded={expanded}' : 'accessibilityState={{ expanded }}');
    expect(src).toContain(app === 'web-vertical-slice' ? 'if (pressedOutside.current && outside(e)) onClose();' : 'testID="home-diary-outside" accessible={false} onPress={onClose}');
  });

  it('狀態面板展開時有透明層，點外面只收合', () => {
    expect(read('screens/home-status-bar.tsx')).toContain(app === 'web-vertical-slice' ? 'className="home-status-backdrop" onClick={onToggle}' : 'onResponderRelease={props.onToggle}');
  });

  it('離開領養時清空', () => expect(read('App.tsx')).toMatch(/if \(previousId !== null\) (?:\{[^}]*)?void petCare\.forget\(\);/));
});
