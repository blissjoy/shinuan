/** 新手引導視窗（PRD §8.D.2）；步驟與文案由 @shinuan/pet-session 提供。網頁沒有放養與貓門。 */
import { useEffect, useRef, useState } from 'react';
import { HOME_GUIDE_LABELS, homeGuideSteps } from '@shinuan/pet-session';
import { Button } from '../components/ui';
import { pairClass } from '../view-model/ui-tokens';
import { HOME_ICON_URLS } from './screens';

const STEPS = homeGuideSteps({ roam: false });

export function HomeGuide({ onClose }: { readonly onClose: () => void }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  // 原生對話框會蓋住整頁、留住焦點，並支援 Esc 關閉。
  useEffect(() => {
    const box = dialog.current;
    box?.showModal();
    return () => box?.close();
  }, []);
  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;
  return (
    <dialog ref={dialog} className={`home-guide ${pairClass('sheet.text')}`} aria-label={HOME_GUIDE_LABELS.title} onCancel={(e) => { e.preventDefault(); onClose(); }} data-testid="home-guide">
      <div className="home-guide-step" aria-live="polite" data-step={step.id} data-testid="home-guide-step">
        {step.icon !== null && <img src={HOME_ICON_URLS[step.icon]} alt="" />}
        <h2>{step.title}</h2>
        <p>{step.text}</p>
      </div>
      <div className="home-guide-actions">
        <Button kind="secondary" testId="home-guide-skip" onClick={onClose}>{HOME_GUIDE_LABELS.skip}</Button>
        <Button kind="primary" testId="home-guide-next" autoFocus onClick={() => (last ? onClose() : setIndex(index + 1))}>{last ? HOME_GUIDE_LABELS.done : HOME_GUIDE_LABELS.next}</Button>
      </div>
    </dialog>
  );
}
