/**
 * SCR-ADOPT-01「拾起你我緣分」配對中控台（#232 PR-2，取代選父母→配對預覽兩頁流程）。
 * UI 不解讀基因型：花色渲染以 `topCoats[i].appearance`／父母 `displayAppearance` 為輸入（compose-service 的 appearance 入口）。
 */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ParentPairView, PairingPreviewView, ParentView } from '@shinuan/adoption-flow';

type PetAppearance = ParentView['displayAppearance'];
import { Button, Chip } from '../components/ui';
import { getAppearanceImageUrl } from '../compositing/compose-service';
import { buildPreviewSlots, buildProbabilityBar, parentSummaryTagLabels, parentsByGender } from '../view-model/hub';
import { isOfferedPair, parentName } from '../view-model/parents';
import { pairClass } from '../view-model/ui-tokens';
import { HUB_ASSETS } from './hub-assets';

type ImgState = 'pending' | 'ready' | 'failed';

/** 以 appearance 渲染單張花色圖；失敗時顯示後備底色，不丟例外。 */
function AppearanceImage({ appearance, testId, alt }: { appearance: PetAppearance; testId: string; alt: string }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<ImgState>('pending');
  useEffect(() => {
    let alive = true;
    setState('pending');
    getAppearanceImageUrl(appearance as never).then(
      (u) => {
        if (!alive) return;
        setUrl(u);
        setState('ready');
      },
      () => {
        if (alive) setState('failed');
      },
    );
    return () => {
      alive = false;
    };
  }, [appearance]);
  return (
    <span className="hub-appearance" data-testid={testId} data-appearance-state={state}>
      {url !== null ? <img className="hub-appearance-img" src={url} alt={alt} /> : null}
    </span>
  );
}

interface ParentSlotProps {
  readonly role: 'father' | 'mother';
  readonly parentId: string;
  readonly view: ParentView | undefined;
  readonly onOpen: () => void;
}

function HubParentCard({ role, parentId, view, onOpen }: ParentSlotProps): React.JSX.Element {
  const isFather = role === 'father';
  const tags = view === undefined ? [] : parentSummaryTagLabels(view);
  return (
    <button type="button" className={`hub-parent-card ${pairClass('card.text')}`} onClick={onOpen} data-testid={`hub-${role}-card`} data-parent-id={parentId}>
      {view !== undefined ? <AppearanceImage appearance={view.displayAppearance} testId={`hub-${role}-image`} alt={parentName(parentId)} /> : null}
      <img className="hub-gender-badge" src={isFather ? HUB_ASSETS.genderMale : HUB_ASSETS.genderFemale} alt={isFather ? '爸爸' : '媽媽'} />
      <img className="hub-check" src={HUB_ASSETS.selectedCheck} alt="已選取" />
      <span className="parent-name" data-testid={`pair-${role}`}>
        {view?.parent.name ?? parentName(parentId)}
      </span>
      {tags.length > 0 ? (
        <span className="hub-tags" data-testid={`hub-${role}-tags`}>
          {tags.map((t) => (
            <Chip key={t} pair={isFather ? 'chip.sky' : 'chip.pink'}>
              {t}
            </Chip>
          ))}
        </span>
      ) : null}
    </button>
  );
}

interface PickerProps {
  readonly gender: 'male' | 'female';
  readonly views: readonly ParentView[] | undefined;
  readonly pairs: readonly ParentPairView[];
  readonly otherId: string;
  readonly currentId: string;
  readonly onPick: (parentId: string) => void;
  readonly onCancel: () => void;
}

function ParentPicker({ gender, views, pairs, otherId, currentId, onPick, onCancel }: PickerProps): React.JSX.Element {
  const isMale = gender === 'male';
  const candidates =
    views === undefined
      ? []
      : parentsByGender(views, gender).map((v) => ({ id: v.parent.parentId, name: v.parent.name, tags: parentSummaryTagLabels(v) }));
  return (
    <div className={`card hub-picker ${pairClass('card.text')}`} data-testid="parent-picker" data-gender={gender}>
      <h2 className={`heading ${pairClass('page.text')}`}>{isMale ? '換一隻爸爸' : '換一隻媽媽'}</h2>
      <div className="hub-picker-list">
        {candidates.map((c) => {
          const ok = isOfferedPair(pairs, isMale ? c.id : otherId, isMale ? otherId : c.id);
          return (
            <button
              key={c.id}
              type="button"
              className={`parent-card selectable ${c.id === currentId ? 'selected' : ''} ${pairClass('card.text')}`}
              disabled={!ok}
              onClick={() => onPick(c.id)}
              data-testid={`parent-card-${c.id}`}
              data-selected={c.id === currentId}
            >
              <span className="parent-name">{c.name}</span>
              {c.tags.map((t) => (
                <Chip key={t} pair={isMale ? 'chip.sky' : 'chip.pink'}>
                  {t}
                </Chip>
              ))}
            </button>
          );
        })}
      </div>
      <Button kind="secondary" onClick={onCancel} testId="btn-picker-cancel">
        取消
      </Button>
    </div>
  );
}

export interface HubScreenProps {
  readonly preview: PreviewLike;
  readonly pairs: readonly ParentPairView[];
  /** `source.listParents?.()`；無（mock）時父母卡降級為名稱文字卡。 */
  readonly parentViews: readonly ParentView[] | undefined;
  readonly picking: 'father' | 'mother' | null;
  readonly onOpenPicker: (role: 'father' | 'mother') => void;
  readonly onClosePicker: () => void;
  readonly onPick: (role: 'father' | 'mother', parentId: string) => void;
  readonly onBirth: () => void;
  readonly birthLabel?: string | undefined;
  /** 今日免費 X/3 胎文字；null 不顯示。 */
  readonly freeText: string | null;
  readonly extra?: ReactNode;
}

type PreviewLike = PairingPreviewView;

export function HubScreen({ preview, pairs, parentViews, picking, onOpenPicker, onClosePicker, onPick, onBirth, birthLabel = '迎接一胎小貓', freeText, extra }: HubScreenProps): React.JSX.Element {
  const slots = buildPreviewSlots(preview.topCoats);
  const bar = buildProbabilityBar(preview);
  const viewOf = (id: string): ParentView | undefined => parentViews?.find((v) => v.parent.parentId === id);
  return (
    <section className="screen hub-screen" data-testid="screen-adopt-hub">
      <img className="hub-bg" src={HUB_ASSETS.background} alt="" aria-hidden="true" data-testid="hub-bg" />
      <div className="hub-content">
        <h1 className={`heading ${pairClass('page.text')}`} data-testid="hub-title">
          拾起你我緣分
        </h1>
        <div className="hub-pair-row">
          <HubParentCard role="father" parentId={preview.fatherParentId} view={viewOf(preview.fatherParentId)} onOpen={() => onOpenPicker('father')} />
          <img className="hub-heart" src={HUB_ASSETS.doubleHeart} alt="" aria-hidden="true" />
          <HubParentCard role="mother" parentId={preview.motherParentId} view={viewOf(preview.motherParentId)} onOpen={() => onOpenPicker('mother')} />
        </div>
        {picking !== null ? (
          <ParentPicker
            gender={picking === 'father' ? 'male' : 'female'}
            views={parentViews}
            pairs={pairs}
            otherId={picking === 'father' ? preview.motherParentId : preview.fatherParentId}
            currentId={picking === 'father' ? preview.fatherParentId : preview.motherParentId}
            onPick={(id) => onPick(picking, id)}
            onCancel={onClosePicker}
          />
        ) : null}
        <div className="hub-slots" data-testid="hub-slots">
          {slots.map((s) =>
            s.kind === 'coat' ? (
              <span key={s.index} className="hub-slot solid" data-testid={`hub-slot-${s.index}`} data-slot-kind="coat">
                <AppearanceImage appearance={s.coat.appearance} testId={`hub-slot-image-${s.index}`} alt="可能的花色" />
              </span>
            ) : (
              <span key={s.index} className="hub-slot dashed" data-testid={`hub-slot-${s.index}`} data-slot-kind="mystery">
                <img className="hub-mystery" src={HUB_ASSETS.mystery} alt="未解鎖" />
              </span>
            ),
          )}
        </div>
        <div className="prob-bar" data-testid="prob-bar" role="img" aria-label={bar.map((s) => `${s.label} ${s.pct}%`).join('，')}>
          {bar.map((s) => (
            <span key={s.key} className={`prob-seg prob-${s.colorRole}`} style={{ flexGrow: s.widthPct }} data-pct={s.pct} />
          ))}
        </div>
        <div className="prob-labels">
          {bar.map((s) => (
            <span key={s.key} className={`prob-label ${pairClass('page.text')}`} data-testid={`prob-${s.key}`}>
              {s.label}
              <br />
              {s.pct}%
            </span>
          ))}
        </div>
        {freeText !== null ? (
          <span className={`hub-free ${pairClass('card.text')}`} data-testid="free-badge">
            <img className="hub-free-icon" src={HUB_ASSETS.catPaw} alt="" aria-hidden="true" />
            {freeText}
          </span>
        ) : null}
        {extra}
        <div className="sticky-actions">
          <Button kind="primary" onClick={onBirth} testId="btn-birth">
            <img className="hub-btn-icon" src={HUB_ASSETS.sparkleStars} alt="" aria-hidden="true" />
            {birthLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
