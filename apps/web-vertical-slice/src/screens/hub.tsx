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
import { buildPreviewSlots, buildProbabilityBar, parentSummaryTagLabels } from '../view-model/hub';
import { isOfferedPair, parentName } from '../view-model/parents';
import { pairClass } from '../view-model/ui-tokens';
import { CatRoomScreen } from './cat-room';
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
      <span className={`hub-photo-frame ${isFather ? 'hub-photo-frame-father' : 'hub-photo-frame-mother'}`} data-testid={`hub-${role}-frame`}>
        {view !== undefined ? <AppearanceImage appearance={view.displayAppearance} testId={`hub-${role}-image`} alt={parentName(parentId)} /> : null}
        <span className="hub-swap-icon" data-testid={`hub-${role}-swap`} aria-hidden="true">
          ↻
        </span>
      </span>
      <span className={`hub-role-pill ${isFather ? 'hub-role-father' : 'hub-role-mother'}`} data-testid={`hub-${role}-role`}>
        {isFather ? '♂ 爸爸' : '♀ 媽媽'}
      </span>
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
  if (picking !== null) {
    // SCR-ADOPT-02A／02B：貓屋取代原平面挑選清單；返回不變更已選父母，確認才換貓（由 App 送 swapParentsActions）。
    const isFather = picking === 'father';
    const otherId = isFather ? preview.motherParentId : preview.fatherParentId;
    return (
      <CatRoomScreen
        role={picking}
        views={parentViews}
        currentId={isFather ? preview.fatherParentId : preview.motherParentId}
        isOffered={(id) => isOfferedPair(pairs, isFather ? id : otherId, isFather ? otherId : id)}
        onConfirm={(id) => onPick(picking, id)}
        onBack={onClosePicker}
      />
    );
  }
  const slots = buildPreviewSlots(preview.topCoats);
  const bar = buildProbabilityBar(preview);
  const viewOf = (id: string): ParentView | undefined => parentViews?.find((v) => v.parent.parentId === id);
  return (
    <section className="screen hub-screen" data-testid="screen-adopt-hub">
      <img className="hub-bg" src={HUB_ASSETS.background} alt="" aria-hidden="true" data-testid="hub-bg" />
      <div className="hub-content">
        {freeText !== null ? (
          <span className={`hub-free ${pairClass('card.text')}`} data-testid="free-badge">
            <img className="hub-free-icon" src={HUB_ASSETS.catPaw} alt="" aria-hidden="true" />
            {freeText}
          </span>
        ) : null}
        <div className="hub-pair-row">
          <HubParentCard role="father" parentId={preview.fatherParentId} view={viewOf(preview.fatherParentId)} onOpen={() => onOpenPicker('father')} />
          <img className="hub-heart" src={HUB_ASSETS.doubleHeart} alt="" aria-hidden="true" />
          <HubParentCard role="mother" parentId={preview.motherParentId} view={viewOf(preview.motherParentId)} onOpen={() => onOpenPicker('mother')} />
        </div>
        <h2 className={`hub-prob-title ${pairClass('page.text')}`} data-testid="hub-prob-title">
          這對爸媽的寶寶預測
        </h2>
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
        <div className="hub-slots" data-testid="hub-slots">
          {slots.map((s) =>
            s.kind === 'coat' ? (
              <span key={s.index} className="hub-slot solid" data-testid={`hub-slot-${s.index}`} data-slot-kind="coat">
                <AppearanceImage appearance={s.coat.appearance} testId={`hub-slot-image-${s.index}`} alt="可能的花色" />
                <span className="hub-slot-frost" aria-hidden="true" data-testid={`hub-slot-frost-${s.index}`} />
              </span>
            ) : (
              <span key={s.index} className="hub-slot dashed" data-testid={`hub-slot-${s.index}`} data-slot-kind="mystery">
                <img className="hub-mystery" src={HUB_ASSETS.mystery} alt="未解鎖" />
              </span>
            ),
          )}
        </div>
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
