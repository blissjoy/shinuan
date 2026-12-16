/**
 * SCR-ADOPT-02A／02B 爸爸／媽媽貓屋（#201）：取代 #232 中控台暫用的平面挑選清單。
 * UI 不解讀基因型：標籤文字一律來自 `view-model/cat-room.ts`（經 parentSummaryTagLabels）。
 * 背景與圖示以 `<img>` 呈現（不寫 CSS `url(`）；站位為百分比設定值；光圈／Zzz 為 CSS 動畫。
 */
import { useEffect, useState } from 'react';
import type { ParentView } from '@shinuan/adoption-flow';
import { getAppearanceImageUrl } from '../compositing/compose-service';
import { Chip } from '../components/ui';
import {
  CAT_ROOM_BASE_ASPECT,
  buildCatRoomView,
  changeCatRoomPage,
  createCatRoomState,
  selectCatInRoom,
  selectCatRoomBreed,
  type CatRoomRole,
} from '../view-model/cat-room';
import {
  CAT_ROOM_DRAWER_DEFAULT_COLLAPSED,
  EMPTY_PICK_STATE,
  cancelFocus,
  focusCat,
  staggerDelaySeconds,
  togglePick,
  type PickState,
} from '../view-model/adoption-ux';
import { pairClass } from '../view-model/ui-tokens';
import { CAT_ROOM_ASSETS } from './cat-room-assets';

type ImgState = 'pending' | 'ready' | 'failed';

/** 複用唯一 7 層渲染器（getAppearanceImageUrl）；無 displayAppearance（mock 降級）或失敗時退回色塊＋名稱。 */
function CatImage({ view, className, testId }: { view: ParentView; className: string; testId: string }): React.JSX.Element {
  const appearance = view.displayAppearance;
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<ImgState>(appearance === undefined ? 'failed' : 'pending');
  useEffect(() => {
    if (appearance === undefined) {
      setState('failed');
      return undefined;
    }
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
    <span className={`catroom-img-wrap ${className}`} data-testid={testId} data-appearance-state={state}>
      {url !== null && state === 'ready' ? (
        <img className="catroom-img" src={url} alt={view.parent.name} />
      ) : (
        <span className="catroom-img-fallback">{view.parent.name}</span>
      )}
    </span>
  );
}

export interface CatRoomScreenProps {
  readonly role: CatRoomRole;
  /** 全部候選父母（元件內依性別隔離）；undefined（mock 無 listParents）視為空。 */
  readonly views: readonly ParentView[] | undefined;
  /** 目前中控台已選之父母（進房預設聚焦）。 */
  readonly currentId: string;
  /** 該貓與另一方是否為可配對（不可配對時確認鈕停用）。 */
  readonly isOffered: (parentId: string) => boolean;
  readonly onConfirm: (parentId: string) => void;
  readonly onBack: () => void;
}

export function CatRoomScreen({ role, views, currentId, isOffered, onConfirm, onBack }: CatRoomScreenProps): React.JSX.Element {
  const [state, setState] = useState(() => createCatRoomState(role, views ?? [], currentId));
  const [breedOpen, setBreedOpen] = useState(false);
  const view = buildCatRoomView(state);
  const isFather = role === 'father';
  const info = view.infoCard;
  const [pick, setPick] = useState<PickState>(EMPTY_PICK_STATE);
  const [collapsed, setCollapsed] = useState(CAT_ROOM_DRAWER_DEFAULT_COLLAPSED);
  return (
    <section className="screen catroom-screen" data-testid="screen-catroom" data-role={role} data-screen-id={isFather ? 'SCR-ADOPT-02A' : 'SCR-ADOPT-02B'}>
      <div className="catroom-stage" style={{ aspectRatio: `${CAT_ROOM_BASE_ASPECT.width} / ${CAT_ROOM_BASE_ASPECT.height}` }}>
        <img className="catroom-bg" src={isFather ? CAT_ROOM_ASSETS.backgroundFather : CAT_ROOM_ASSETS.backgroundMother} alt="" aria-hidden="true" data-testid="catroom-bg" />

        <div className="catroom-topbar">
          <button type="button" className="catroom-back" onClick={onBack} data-testid="catroom-back" aria-label="返回">
            <img src={CAT_ROOM_ASSETS.back} alt="返回" />
          </button>
          <div className="catroom-breed">
          <button
            type="button"
            className={`catroom-breed-capsule ${pairClass('card.text')}`}
            onClick={() => setBreedOpen((o) => !o)}
            aria-expanded={breedOpen}
            data-testid="catroom-breed-capsule"
            data-breed-id={view.breedId}
          >
            <img
              className="catroom-breed-gender"
              src={isFather ? CAT_ROOM_ASSETS.genderMale : CAT_ROOM_ASSETS.genderFemale}
              alt=""
              aria-hidden="true"
              data-testid="catroom-role-badge"
              data-role-badge={isFather ? 'male' : 'female'}
            />
            <span data-testid="catroom-breed-label">{view.breedCapsuleLabel}</span>
            <img className="catroom-breed-caret" src={CAT_ROOM_ASSETS.breedDropdown} alt="" aria-hidden="true" />
          </button>
          {breedOpen ? (
            <ul className={`catroom-breed-menu ${pairClass('card.text')}`} data-testid="catroom-breed-menu">
              {view.breedOptions.map((o) => (
                <li key={o.breedId}>
                  <button
                    type="button"
                    className={`catroom-breed-option ${o.active ? 'active' : ''}`}
                    onClick={() => {
                      setState(selectCatRoomBreed(state, o.breedId));
                      setBreedOpen(false);
                    }}
                    data-testid={`catroom-breed-option-${o.breedId}`}
                    data-active={o.active}
                    data-count={o.count}
                  >
                    {o.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          </div>
          <span className="catroom-topbar-spacer" aria-hidden="true" />
        </div>

        {view.showRoomPagination ? (
          <div className="catroom-dots" data-testid="catroom-dots" aria-label={view.pageLabel}>
            {view.pageDots.map((d) => (
              <span key={d.index} className={`catroom-dot ${d.active ? 'active' : ''}`} data-testid={`catroom-dot-${d.index}`} data-active={d.active} />
            ))}
          </div>
        ) : null}

        {view.showRoomNavArrows ? (
          <>
            <button
              type="button"
              className="catroom-arrow catroom-arrow-left"
              disabled={!view.canGoPrev}
              onClick={() => setState(changeCatRoomPage(state, -1))}
              data-testid="catroom-arrow-prev"
              aria-label="上一間房"
            >
              <img src={CAT_ROOM_ASSETS.chevron} alt="上一間房" />
            </button>
            <button
              type="button"
              className="catroom-arrow catroom-arrow-right"
              disabled={!view.canGoNext}
              onClick={() => setState(changeCatRoomPage(state, 1))}
              data-testid="catroom-arrow-next"
              aria-label="下一間房"
            >
              <img className="catroom-flip" src={CAT_ROOM_ASSETS.chevron} alt="下一間房" />
            </button>
          </>
        ) : null}

        {pick.focusedId !== null ? <div className="litter-focus-dim" data-testid="catroom-focus-dim" aria-hidden="true" /> : null}

        {view.slots.map((s, slotIndex) => {
          const focused = pick.focusedId === s.parentId;
          const picked = pick.pickedId === s.parentId;
          return (
          <div
            key={s.parentId}
            className={`catroom-slot${focused ? ' litter-kitten-focused' : ''}${picked ? ' litter-kitten-picked' : ''}`}
            style={{
              left: focused ? '50%' : `${s.anchor.xPct}%`,
              top: focused ? '56%' : `${s.anchor.yPct}%`,
              zIndex: focused ? 8 : s.selected ? 4 : 2,
            }}
            data-testid={`catroom-slot-${s.parentId}`}
            data-anchor={s.anchor.id}
            data-selected={s.selected}
            data-focused={focused}
            data-picked={picked}
          >
            {picked ? (
              <span className="pick-hearts" aria-hidden="true">
                <img className="pick-heart pick-heart-a" src={CAT_ROOM_ASSETS.doubleHeart} alt="" />
                <img className="pick-heart pick-heart-b" src={CAT_ROOM_ASSETS.doubleHeart} alt="" />
                <img className="pick-heart pick-heart-c" src={CAT_ROOM_ASSETS.doubleHeart} alt="" />
              </span>
            ) : null}
            {picked ? (
              <span className="pick-check" data-testid={`catroom-pick-check-${s.parentId}`} aria-label="已選定">
                ✓
              </span>
            ) : null}
            {focused ? <span className="catroom-beam" aria-hidden="true" data-testid={`catroom-beam-${s.parentId}`} /> : null}
            {focused ? <span className="catroom-ring" data-testid={`catroom-ring-${s.parentId}`} /> : null}
            {s.showSleepZzz && !focused ? <img className="catroom-zzz" src={CAT_ROOM_ASSETS.sleepZzz} alt="" aria-hidden="true" data-testid={`catroom-zzz-${s.parentId}`} /> : null}
            <button
              type="button"
              className="catroom-cat"
              style={{
                width: `${Math.round(s.anchor.scale * 100 * (focused ? 1.3 : 1))}%`,
                transform: s.anchor.flipX ? 'scaleX(-1)' : 'none',
                animationDelay: `${staggerDelaySeconds(slotIndex)}s`,
              }}
              onClick={() => {
                setState(selectCatInRoom(state, s.parentId));
                setPick((p) => focusCat(p, s.parentId));
              }}
              onDoubleClick={() => {
                setState(selectCatInRoom(state, s.parentId));
                setPick((p) => togglePick(p, s.parentId));
              }}
              data-testid={`catroom-cat-${s.parentId}`}
              data-selected={s.selected}
              aria-label={s.view.parent.name}
              aria-pressed={s.selected}
            >
              <CatImage view={s.view} className="catroom-cat-img" testId={`catroom-catimg-${s.parentId}`} />
            </button>
            {focused ? (
              <div className="focus-actions" data-testid="catroom-focus-actions">
                <button
                  type="button"
                  className={`btn btn-primary ${pairClass('button.primary')}`}
                  disabled={!isOffered(s.parentId)}
                  onClick={() => onConfirm(s.parentId)}
                  data-testid="btn-focus-pick"
                >
                  ♡ 選這隻
                </button>
                <button type="button" className={`btn btn-secondary ${pairClass('button.secondary')}`} onClick={() => setPick((p) => cancelFocus(p))} data-testid="btn-focus-cancel">
                  取消
                </button>
              </div>
            ) : null}
          </div>
          );
        })}

        {pick.pickedId !== null && isOffered(pick.pickedId) ? (
          <button type="button" className={`btn btn-primary litter-go-home ${pairClass('button.primary')}`} onClick={() => onConfirm(pick.pickedId as string)} data-testid="catroom-confirm">
            {isFather ? '就選牠當爸爸 →' : '就選牠當媽媽 →'}
          </button>
        ) : null}

        <div className={`catroom-drawer${collapsed ? ' is-collapsed' : ''}`} data-collapsed={collapsed}>
          <button
            type="button"
            className="drawer-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? '展開面板' : '收合面板'}
            data-testid="catroom-drawer-toggle"
          >
            {collapsed ? '▲' : '▼'}
          </button>
          <div className="catroom-avatars" data-testid="catroom-avatars">
            {view.slots.map((s) => (
              <button
                key={s.parentId}
                type="button"
                className={`catroom-avatar ${s.selected ? 'selected' : ''}`}
                onClick={() => setState(selectCatInRoom(state, s.parentId))}
                data-testid={`catroom-avatar-${s.parentId}`}
                data-selected={s.selected}
                aria-label={s.view.parent.name}
                aria-pressed={s.selected}
              >
                <CatImage view={s.view} className="catroom-avatar-img" testId={`catroom-avimg-${s.parentId}`} />
              </button>
            ))}
          </div>
          {info !== null ? (
            <div className={`catroom-info ${pairClass('sheet.text')}`} data-testid="catroom-info" data-parent-id={info.parentId}>
              <div className="catroom-info-head">
                <img className="catroom-gender" src={isFather ? CAT_ROOM_ASSETS.genderMale : CAT_ROOM_ASSETS.genderFemale} alt={info.roleLabel} />
                <span className="parent-name" data-testid="catroom-info-name">
                  {info.name}
                </span>
                <span className="catroom-info-role" data-testid="catroom-info-role">
                  {info.roleLabel}・{info.breedLabel}
                </span>
              </div>
              {info.summaryTagLabels.length > 0 ? (
                <span className="hub-tags catroom-info-tags" data-testid="catroom-info-tags">
                  {info.summaryTagLabels.map((t) => (
                    <Chip key={t} pair={isFather ? 'chip.sky' : 'chip.pink'}>
                      {t}
                    </Chip>
                  ))}
                </span>
              ) : null}
              {info.hasPlaceholderWarning ? (
                <ul className="catroom-warnings" data-testid="catroom-info-warning">
                  {info.placeholderWarnings.map((w) => (
                    <li key={`${w.code}:${w.field}`}>{w.message}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <div className={`catroom-info ${pairClass('sheet.text')}`} data-testid="catroom-empty">
              這個品種還沒有候選貓
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
