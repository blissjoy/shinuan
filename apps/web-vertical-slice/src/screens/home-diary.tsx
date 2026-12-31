/** 貓咪日記（PRD §8.D.1）：狀態面板裡的入口與日記視窗；內容與文案由 @shinuan/pet-session 提供。 */
import { useEffect, useRef, useState } from 'react';
import { DIARY_KEEP_DAYS, DIARY_LABELS, diaryKeepLabel, type CatDiary, type DiaryView } from '@shinuan/pet-session';
import { Button } from '../components/ui';
import { pairClass } from '../view-model/ui-tokens';

function DiarySheet({ diary, kittenId, onClose }: { readonly diary: CatDiary; readonly kittenId: string; readonly onClose: () => void }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<DiaryView | null>(null);
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({});
  // 按下與放開都在視窗外才關閉，從裡面拖出去不算。
  const pressedOutside = useRef(false);
  const outside = (e: React.MouseEvent<HTMLDialogElement>): boolean => {
    const box = e.currentTarget.getBoundingClientRect();
    return e.target === e.currentTarget && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  };
  useEffect(() => {
    let closed = false;
    const load = (): void => void diary.read(kittenId).then((next) => { if (!closed) setView(next); });
    load();
    const unsubscribe = diary.subscribe(load);
    return () => {
      closed = true;
      unsubscribe();
    };
  }, [diary, kittenId]);
  // 原生對話框會蓋住整頁、留住焦點，並支援 Esc 關閉。
  useEffect(() => {
    const box = dialog.current;
    box?.showModal();
    return () => box?.close();
  }, []);
  return (
    <dialog ref={dialog} className={`home-diary ${pairClass('sheet.text')}`} aria-label={DIARY_LABELS.title} onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { pressedOutside.current = outside(e); }} onClick={(e) => { if (pressedOutside.current && outside(e)) onClose(); }} data-testid="home-diary">
      <h2>{DIARY_LABELS.title}</h2>
      <div className="home-diary-list" tabIndex={0}>
        {view?.days.length === 0 && <p data-testid="home-diary-empty">{DIARY_LABELS.empty}</p>}
        {view?.days.map((day) => {
          const expanded = toggled[day.key] ?? day.today;
          return (
            <section key={day.key}>
              <h3>
                <button type="button" className="home-diary-day" aria-expanded={expanded} onClick={() => setToggled({ ...toggled, [day.key]: !expanded })} data-testid={`home-diary-day-${day.key}`}>
                  {day.label}
                  <span aria-hidden="true">{expanded ? '▲' : '▼'}</span>
                </button>
              </h3>
              {expanded && day.summary !== null && <p>{day.summary}</p>}
              {expanded && day.items.map((item) => (
                <p key={item.key} className="home-diary-row">
                  <span className="home-diary-time">{item.time}</span>
                  {item.text}
                </p>
              ))}
            </section>
          );
        })}
      </div>
      <fieldset className="home-diary-keep">
        <legend>{DIARY_LABELS.keep}</legend>
        {DIARY_KEEP_DAYS.map((days) => (
          <label key={days}>
            <input type="radio" name="home-diary-keep" checked={view?.keepDays === days} onChange={() => void diary.setKeepDays(days)} data-testid={`home-diary-keep-${days}`} />
            {diaryKeepLabel(days)}
          </label>
        ))}
      </fieldset>
      <Button kind="primary" testId="home-diary-close" onClick={onClose}>{DIARY_LABELS.close}</Button>
    </dialog>
  );
}

export function HomeDiary(props: { readonly diary: CatDiary; readonly kittenId: string }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="secondary" testId="home-diary-open" onClick={() => setOpen(true)}>{DIARY_LABELS.title}</Button>
      {open && <DiarySheet {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
