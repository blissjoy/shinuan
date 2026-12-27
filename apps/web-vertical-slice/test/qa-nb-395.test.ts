import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('../src/styles/app.css');
const rule = (selector: string): string => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

describe('SHINUAN-ART-FIX-395 QA 非阻擋問題', () => {
  it('NB-1：進入命名畫面（含錯誤訊息出現）時把命名卡捲進視窗', () => {
    const src = read('../src/screens/litter-room.tsx');
    expect(src).toContain('<div ref={modalRef} className={`litter-modal ');
    expect(src).toContain("el.scrollIntoView({ block: el.offsetHeight <= window.innerHeight ? 'nearest' : 'start' })");
    expect(src).toContain('}, [shown]);');
  });

  it('NB-4：爸媽卡片兩欄可縮到內容以下，名稱與相框不撐開欄寬', () => {
    expect(rule('.hub-pair-row')).toContain('grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);');
    expect(rule('.hub-parent-card')).toContain('min-width: 0;');
    expect(rule('.hub-parent-card')).toContain('overflow-wrap: anywhere;');
    expect(rule('.hub-photo-frame')).toContain('max-width: 100%;');
  });

  it('NB-5：首頁的載入與失敗訊息掛到房間舞台，不在跟著貓移動的圖層內', () => {
    expect(read('../src/screens/screens.tsx')).toContain('<RiveStage kitten={kitten} messageHost={stageBox} ');
    const stage = read('../src/rive-stage/RiveStage.tsx');
    expect(stage).toContain('createPortal(messages, host)');
    expect(stage).toContain('useEffect(() => setHost(messageHost?.current ?? null), [messageHost]);');
    expect(css).not.toContain('.home-cat .stage-error');
    expect(css).not.toContain('.home-cat .stage-status');
    expect(css).toContain('.home-stage > .stage-status,\n.home-stage > .stage-error {\n  position: absolute;');
  });

  it('NB-6：長路徑可斷行，訊息蓋在家具之上', () => {
    const shared = css.split('\n.stage-error,\n.error-banner {')[1]!.split('}')[0]!;
    expect(shared).toContain('overflow-wrap: anywhere;');
    expect(css.split('\n.home-stage > .stage-error {\n  position: absolute;')[1]!.split('}')[0]).toContain('z-index: 20;');
  });
});
