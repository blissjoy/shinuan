/**
 * SCR-ADOPT-03 暖暖育兒房與 MOD-ADOPT-04 成為我的伴伴命名彈窗（#202）。
 * 取代第一版卡片式 LitterScreen／ViewKittenScreen／NamingScreen。UI 不解讀基因型、不計算遺傳：
 * 全部文字與選取邏輯來自 `view-model/litter-room.ts`、`view-model/naming.ts`。
 * 背景與圖示一律 `<img>`（不寫 CSS `url(`）；站位為百分比；VFX-01／03／04 為 CSS 動畫＋既有圖示。
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KittenView, LitterView, ParentView, R1LitterStatus } from '@shinuan/adoption-flow';
import { getAppearanceImageUrl, getCardImageUrl } from '../compositing/compose-service';
import { Chip } from '../components/ui';
import {
  LITTER_ROOM_BASE_ASPECT,
  LITTER_ROOM_PARENT_ANCHORS,
  LITTER_ROOM_SELECTED_SCALE,
  buildLitterRoomView,
  createLitterRoomState,
  selectLitterKitten,
  type LitterRoomState,
} from '../view-model/litter-room';
import {
  EMPTY_PICK_STATE,
  FOCUS_CANCEL_LABEL,
  adoptPick,
  cancelFocus,
  focusCat,
  kittenPlayTiming,
  raisedAnchorOf,
  type PickState,
} from '../view-model/adoption-ux';
import { PET_NAME_MAX_LENGTH_HINT, getPetNameErrorMessage, pickNextRandomPetName } from '../view-model/naming';
import { personalityWords } from '../view-model/kitten-card';
import { pairClass } from '../view-model/ui-tokens';
import { LITTER_ROOM_ASSETS } from './litter-room-assets';

type ImgState = 'pending' | 'ready' | 'failed';

/** 7 層靜態快照（256px；沿用卡片版 getCardImageUrl，同一個合成管線）。 */
function KittenImage({ view, className, testId }: { view: KittenView; className: string; testId: string }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<ImgState>('pending');
  useEffect(() => {
    let alive = true;
    setState('pending');
    getCardImageUrl(view).then(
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
  }, [view]);
  return (
    <span className={`catroom-img-wrap ${className}`} data-testid={testId} data-image-state={state === 'ready' ? 'ready' : state === 'failed' ? 'error' : 'loading'}>
      {url !== null && state === 'ready' ? <img className="catroom-img" src={url} alt="小貓" /> : <span className="catroom-img-fallback">{state === 'failed' ? '圖片失敗' : '上色中…'}</span>}
    </span>
  );
}

/** 離開確認框內的小貓圖（已選中時顯示）。 */
export function LeaveKittenImage({ view }: { view: KittenView }): React.JSX.Element {
  return <KittenImage view={view} className="leave-kitten-img" testId="leave-kitten-img" />;
}

/** 背景陪伴父母（靜態、不可選）。 */
function ParentImage({ view, testId }: { view: ParentView | undefined; testId: string }): React.JSX.Element {
  const appearance = view?.displayAppearance;
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (appearance === undefined) return undefined;
    let alive = true;
    setFailed(false);
    getAppearanceImageUrl(appearance as never).then(
      (u) => alive && setUrl(u),
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [appearance]);
  return (
    <span className="catroom-img-wrap" data-testid={testId} data-image-state={url !== null ? 'ready' : failed ? 'error' : 'loading'}>
      {url !== null ? <img className="catroom-img" src={url} alt={view?.parent.name ?? '爸媽'} /> : <span className="catroom-img-fallback">{view?.parent.name ?? ''}</span>}
    </span>
  );
}

/** VFX-03 誕生過場：暖光＋手繪貓爪印；時長由 App 依 reduced-motion／測試模式決定。 */
export function BirthTransition({ durationMs, onDone }: { durationMs: number; onDone: () => void }): React.JSX.Element {
  useEffect(() => {
    const t = window.setTimeout(onDone, durationMs);
    return () => window.clearTimeout(t);
  }, [durationMs, onDone]);
  return (
    <div className="litter-birth-fx" data-testid="vfx-birth-transition" style={{ animationDuration: `${durationMs}ms` }} aria-hidden="true">
      <span className="litter-birth-glow" />
      <img className="litter-birth-paw litter-birth-paw-a" src={LITTER_ROOM_ASSETS.paw} alt="" />
      <img className="litter-birth-paw litter-birth-paw-b" src={LITTER_ROOM_ASSETS.paw} alt="" />
      <img className="litter-birth-paw litter-birth-paw-c" src={LITTER_ROOM_ASSETS.paw} alt="" />
    </div>
  );
}

export interface LitterRoomScreenProps {
  readonly litter: LitterView;
  /** 可用於顯示父母外觀（`source.listParents?.()`）；缺 displayAppearance 時退回名稱色塊。 */
  readonly parentViews: readonly ParentView[] | undefined;
  readonly kittens: readonly KittenView[];
  readonly status: R1LitterStatus | null;
  /** 命名時之底層（流程步驟為 VIEW_KITTEN 回房時聚焦之小貓）。 */
  readonly preferredKittenId: string | null;
  /** 左上 ←：由 App 依「是否已選定」決定開哪種確認框。 */
  readonly onBack: () => void;
  /** D-UP-06：雙擊或「選這隻」選定後直接進入命名。 */
  readonly onAdopt: (kittenId: string) => void;
  /** 回報目前已選定（✓）的貓，供 App 的 ← 確認框分流。 */
  readonly onPickedChange?: (kittenId: string | null) => void;
  /** 命名彈窗（NAMING 時由 App 提供；彈窗疊在房間上方）。 */
  readonly modal?: React.ReactNode;
  /** VFX-03 過場節點（有值時疊在最上層）。 */
  readonly intro?: React.ReactNode;
}

export function LitterRoomScreen({ litter, parentViews, kittens, status, preferredKittenId, onBack, onAdopt, onPickedChange, modal, intro }: LitterRoomScreenProps): React.JSX.Element {
  const [state, setState] = useState<LitterRoomState>(() => createLitterRoomState(kittens, preferredKittenId));
  const [pick, setPick] = useState<PickState>(EMPTY_PICK_STATE);
  const view = buildLitterRoomView(state, kittens, status);
  const info = view.infoCard;
  const select = (id: string): void => setState((s) => selectLitterKitten(s, kittens, id));
  useEffect(() => {
    onPickedChange?.(pick.pickedId);
  }, [pick.pickedId, onPickedChange]);
  const fatherView = parentViews?.find((p) => p.parent.parentId === litter.fatherParentId);
  const motherView = parentViews?.find((p) => p.parent.parentId === litter.motherParentId);
  const celebration = view.celebration;
  const [bannerVisible, setBannerVisible] = useState(true);
  useEffect(() => {
    setBannerVisible(true);
  }, [celebration?.kittenId]);

  return (
    <section className="screen catroom-screen litter-screen" data-testid="screen-litter-room" data-screen-id="SCR-ADOPT-03" data-kitten-count={kittens.length}>
      <div className="catroom-stage" style={{ aspectRatio: `${LITTER_ROOM_BASE_ASPECT.width} / ${LITTER_ROOM_BASE_ASPECT.height}` }}>
        <img className="catroom-bg" src={LITTER_ROOM_ASSETS.background} alt="" aria-hidden="true" data-testid="litter-bg" />

        <div className="catroom-topbar">
          <button type="button" className="catroom-back" onClick={onBack} data-testid="litter-back" aria-label="返回">
            <img src={LITTER_ROOM_ASSETS.back} alt="返回" />
          </button>
          <div className={`catroom-title litter-title ${pairClass('card.text')}`}>
            <h2 className="litter-title-text" data-testid="litter-title">
              {view.title}
            </h2>
          </div>
          <span className="catroom-topbar-spacer" aria-hidden="true" />
        </div>

        {celebration !== null && bannerVisible ? (
          <div className={`litter-egg-banner ${pairClass('chip.butter')}`} role="status" data-testid="litter-egg-banner" data-kitten-id={celebration.kittenId} onAnimationEnd={() => undefined}>
            <img className="litter-egg-crown" src={LITTER_ROOM_ASSETS.easterEggCrown} alt="" aria-hidden="true" />
            {celebration.text}
          </div>
        ) : null}

        {LITTER_ROOM_PARENT_ANCHORS.map((a) => (
          <div
            key={a.role}
            className="catroom-slot litter-parent"
            style={{ left: `${a.xPct}%`, top: `${a.yPct}%`, width: `${Math.round(a.scale * 40)}%`, zIndex: 1 }}
            data-testid={`litter-parent-${a.role}`}
            data-anchor={a.id}
            data-selectable="false"
          >
            {a.hasSleepZzz ? <img className="catroom-zzz" src={LITTER_ROOM_ASSETS.sleepZzz} alt="" aria-hidden="true" data-testid="litter-parent-zzz" /> : null}
            <span className="litter-parent-img" style={{ transform: a.flipX ? 'scaleX(-1)' : 'none' }}>
              <ParentImage view={a.role === 'father' ? fatherView : motherView} testId={`litter-parent-img-${a.role}`} />
            </span>
            <span className="litter-parent-role" data-testid={`litter-parent-role-${a.role}`}>
              {a.role === 'father' ? '爸爸' : '媽媽'}
            </span>
          </div>
        ))}

        {pick.focusedId !== null ? <div className="litter-focus-dim" data-testid="litter-focus-dim" aria-hidden="true" /> : null}

        {view.slots.map((s, slotIndex) => {
          const raised = raisedAnchorOf(slotIndex);
          const focused = pick.focusedId === s.kittenId;
          const picked = pick.pickedId === s.kittenId;
          const left = focused ? 50 : raised.xPct;
          const top = focused ? 56 : raised.yPct;
          const scale = focused ? 1.1 : raised.scale;
          return (
          <div
            key={s.kittenId}
            className={`catroom-slot litter-kitten${focused ? ' litter-kitten-focused' : ''}${picked ? ' litter-kitten-picked' : ''}`}
            style={{ left: `${left}%`, top: `${top}%`, width: `${Math.round(scale * 40)}%`, zIndex: focused ? 8 : s.selected ? 4 : 2, opacity: s.opacity }}
            data-testid={`litter-slot-${s.view.kitten.kittenIndex}`}
            data-anchor={s.anchor.id}
            data-selected={s.selected}
            data-focused={focused}
            data-picked={picked}
          >
            {picked ? (
              <span className="pick-hearts" aria-hidden="true" data-testid={`litter-pick-hearts-${s.view.kitten.kittenIndex}`}>
                <img className="pick-heart pick-heart-a" src={LITTER_ROOM_ASSETS.doubleHeart} alt="" />
                <img className="pick-heart pick-heart-b" src={LITTER_ROOM_ASSETS.doubleHeart} alt="" />
                <img className="pick-heart pick-heart-c" src={LITTER_ROOM_ASSETS.doubleHeart} alt="" />
              </span>
            ) : null}
            {picked ? (
              <span className="pick-check" data-testid={`litter-pick-check-${s.view.kitten.kittenIndex}`} aria-label="已選定">
                ✓
              </span>
            ) : null}
            {focused ? <span className="catroom-beam" aria-hidden="true" data-testid={`litter-beam-${s.view.kitten.kittenIndex}`} /> : null}
            {focused ? <span className="catroom-ring" data-testid={`litter-ring-${s.view.kitten.kittenIndex}`} /> : null}
            {celebration !== null && celebration.kittenId === s.kittenId ? (
              <span className="litter-egg-particles" aria-hidden="true" data-testid="vfx-egg-particles">
                <img src={LITTER_ROOM_ASSETS.sparkleStars} alt="" className="litter-particle litter-particle-a" />
                <img src={LITTER_ROOM_ASSETS.doubleHeart} alt="" className="litter-particle litter-particle-b" />
                <img src={LITTER_ROOM_ASSETS.sparkleStars} alt="" className="litter-particle litter-particle-c" />
              </span>
            ) : null}
            <button
              type="button"
              className="catroom-cat litter-cat"
              style={{
                width: '100%',
                transform: `${s.anchor.flipX ? 'scaleX(-1) ' : ''}${focused ? `scale(${LITTER_ROOM_SELECTED_SCALE})` : ''}`.trim() || 'none',
                transformOrigin: 'bottom center',
                ['--kitten-delay' as string]: `${kittenPlayTiming(slotIndex).delayMs - kittenPlayTiming(slotIndex).cycleMs}ms`,
                ['--kitten-cycle' as string]: `${kittenPlayTiming(slotIndex).cycleMs}ms`,
              }}
              onClick={() => {
                select(s.kittenId);
                setPick((p) => focusCat(p, s.kittenId));
              }}
              onDoubleClick={() => {
                select(s.kittenId);
                setPick(adoptPick(s.kittenId));
                onAdopt(s.kittenId);
              }}
              data-testid={`litter-cat-${s.view.kitten.kittenIndex}`}
              data-kitten-id={s.kittenId}
              data-selected={s.selected}
              aria-label={`小貓 ${s.view.kitten.kittenIndex + 1}`}
              aria-pressed={s.selected}
            >
              <KittenImage view={s.view} className="catroom-cat-img" testId={`litter-catimg-${s.view.kitten.kittenIndex}`} />
            </button>
            {focused ? (
              <div className="focus-actions" data-testid="litter-focus-actions">
                {info !== null && info.kittenId === s.kittenId ? (
                  <div className={`catroom-info litter-info ${pairClass('sheet.text')}`} data-testid="litter-info" data-kitten-id={info.kittenId}>
                    <div className="catroom-info-head">
                      <img className="catroom-gender" src={info.card.genderLabel.includes('女') ? LITTER_ROOM_ASSETS.genderFemale : LITTER_ROOM_ASSETS.genderMale} alt="" aria-hidden="true" />
                      <Chip pair={info.card.genderPairId}>
                        <span data-testid="litter-info-gender">{info.card.genderLabel}</span>
                      </Chip>
                      <span className="parent-name" data-testid="litter-info-title">
                        {info.card.title}
                      </span>
                      {info.isEasterEgg ? (
                        <span className={`litter-egg-badge ${pairClass('chip.butter')}`} data-testid="litter-info-egg">
                          <img className="litter-egg-crown" src={LITTER_ROOM_ASSETS.easterEggCrown} alt="" aria-hidden="true" />
                          招財彩蛋
                        </span>
                      ) : null}
                      {info.quirkLabel !== null ? (
                        <span className={`litter-quirk ${pairClass('chip.pink')}`} data-testid="litter-info-quirk">
                          <img className="litter-sparkle" src={LITTER_ROOM_ASSETS.sparkleStars} alt="" aria-hidden="true" />
                          {info.quirkLabel}
                        </span>
                      ) : null}
                    </div>
                    {info.card.placeholderLabel !== null ? (
                      <p className={`placeholder-label ${pairClass('chip.butter')}`} data-testid="placeholder-label">
                        {info.card.placeholderLabel}
                      </p>
                    ) : null}
                    <div className="chip-row litter-tags" data-testid="summary-tags">
                      {info.card.summaryLabels.length === 0 ? <span className={pairClass('card.textSecondary')}>（沒有特別的遺傳線索）</span> : null}
                      {info.card.summaryLabels.map((l, i) => (
                        <Chip key={`${l}-${i}`} pair="chip.butter">
                          {l}
                        </Chip>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div className="focus-buttons">
                  <button type="button" className={`btn btn-primary ${pairClass('button.primary')}`} onClick={() => {
                    setPick(adoptPick(s.kittenId));
                    onAdopt(s.kittenId);
                  }} data-testid="btn-focus-pick">
                    ♡ 選這隻
                  </button>
                  <button type="button" className={`btn btn-secondary ${pairClass('button.secondary')}`} onClick={() => setPick((p) => cancelFocus(p))} data-testid="btn-focus-cancel">
                    {FOCUS_CANCEL_LABEL}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          );
        })}

        <div className="catroom-drawer">
          <div className="catroom-avatars" data-testid="litter-avatars">
            {view.avatarRow.map((a, i) => {
              if (a === null) return <span key={`empty-${i}`} className="catroom-avatar litter-avatar-empty" aria-hidden="true" />;
              const kv = kittens.find((k) => k.kitten.kittenId === a.kittenId)!;
              return (
                <button
                  key={a.kittenId}
                  type="button"
                  className={`catroom-avatar litter-avatar ${a.selected ? 'selected' : ''}`}
                  onClick={() => select(a.kittenId)}
                  data-testid={`litter-avatar-${kv.kitten.kittenIndex}`}
                  data-kitten-id={a.kittenId}
                  data-selected={a.selected}
                  data-easter-egg={a.isEasterEgg}
                  aria-label={`小貓 ${kv.kitten.kittenIndex + 1}`}
                  aria-pressed={a.selected}
                >
                  <KittenImage view={kv} className="catroom-avatar-img" testId={`litter-avimg-${kv.kitten.kittenIndex}`} />
                  {a.isEasterEgg ? <img className="litter-avatar-crown" src={LITTER_ROOM_ASSETS.easterEggCrown} alt="彩蛋" data-testid={`litter-avatar-crown-${kv.kitten.kittenIndex}`} /> : null}
                </button>
              );
            })}
          </div>
          {info === null ? (
            <div className={`catroom-empty-note ${pairClass('card.text')}`} data-testid="litter-empty">
              這胎沒有小貓
            </div>
          ) : null}
        </div>
        {modal}
        {intro}
      </div>
    </section>
  );
}

export interface NamingModalProps {
  readonly kitten: KittenView;
  readonly name: string;
  readonly error: string | null;
  readonly onName: (v: string) => void;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
}

/** MOD-ADOPT-04：疊在育兒房上的繪本風命名彈窗；0 字元／超過上限於前端阻擋送出。 */
export function NamingModal({ kitten, name, error, onName, onBack, onConfirm }: NamingModalProps): React.JSX.Element {
  const [diceIndex, setDiceIndex] = useState(0);
  const lengthError = getPetNameErrorMessage(name);
  const [tried, setTried] = useState(false);
  const shown = error ?? (tried ? lengthError : null);
  const card = { gender: kitten.kitten.genetics.gender };
  const isFemale = card.gender === 'female';
  const modalRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const shownNameRef = useRef(name);
  // 進入本畫面時視窗可能停在捲下去的位置，把整張命名卡捲進視窗；錯誤訊息出現使卡片長高、旋轉或開鍵盤使視窗改變時再做一次。
  useLayoutEffect(() => {
    // 名字剛改過：錯誤訊息是因輸入或隨機取名而變動，不是按確定
    const edited = shownNameRef.current !== name;
    const reveal = (resized: boolean): void => {
      const el = modalRef.current;
      if (el === null) return;
      el.scrollIntoView({ block: el.offsetHeight <= window.innerHeight ? 'nearest' : 'start' });
      // 視窗太矮、卡片仍需內部捲動時：輸入途中留住正在操作的欄位，其餘留住錯誤訊息與確定按鈕。
      const active = document.activeElement;
      if (active !== null && el.contains(active) && (resized ? active instanceof HTMLInputElement : edited)) active.scrollIntoView({ block: 'nearest' });
      else if (shown !== null) confirmRef.current?.scrollIntoView({ block: 'nearest' });
    };
    const onResize = (): void => reveal(true);
    reveal(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [shown]);
  // 須在上面的捲動之後執行，才比得出這次畫面更新有沒有改名字
  useLayoutEffect(() => {
    shownNameRef.current = name;
  }, [name]);
  return (
    <div className="litter-backdrop" data-testid="naming-modal-backdrop">
      <div ref={modalRef} className={`litter-modal ${pairClass('sheet.text')}`} role="dialog" aria-modal="true" aria-label="成為我的伴伴" data-testid="naming-modal" data-screen-id="MOD-ADOPT-04">
        <h3 className="litter-modal-title" data-testid="naming-title">
          成為我的伴伴 ♥
        </h3>
        <div className="litter-modal-preview" data-testid="naming-preview">
          <KittenImage view={kitten} className="litter-modal-avatar" testId="naming-avatar" />
          <span className="litter-modal-meta">
            <img className="catroom-gender" src={isFemale ? LITTER_ROOM_ASSETS.genderFemale : LITTER_ROOM_ASSETS.genderMale} alt="" aria-hidden="true" />
            <span data-testid="naming-gender">{isFemale ? '女寶' : '男寶'}</span>
          </span>
        </div>
        <p className={`caption ${pairClass('sheet.text')}`} data-testid="naming-personality">
          個性：{personalityWords(kitten.kitten.basePersonality).join('・')}
        </p>
        <label className={`field ${pairClass('sheet.text')}`}>
          <span className="caption">名字（{PET_NAME_MAX_LENGTH_HINT}）</span>
          <span className="litter-name-row">
            <input
              className="text-input"
              value={name}
              onChange={(e) => onName(e.target.value)}
              data-testid="name-input"
              aria-invalid={shown !== null}
              placeholder="幫牠取個名字"
            />
            <button
              type="button"
              className={`btn btn-secondary ${pairClass('button.secondary')}`}
              onClick={() => {
                onName(pickNextRandomPetName(name, diceIndex));
                setDiceIndex((i) => i + 7);
                setTried(false);
              }}
              data-testid="btn-random-name"
            >
              <img className="hub-btn-icon" src={LITTER_ROOM_ASSETS.randomDice} alt="" aria-hidden="true" />
              隨機
            </button>
          </span>
        </label>
        {shown !== null ? (
          <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert" data-testid="name-error">
            {shown}
          </p>
        ) : null}
        <div className="nav-row litter-modal-actions">
          <button type="button" className={`btn btn-secondary ${pairClass('button.secondary')}`} onClick={onBack} data-testid="btn-naming-back">
            再想想
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn btn-primary ${pairClass('button.primary')}`}
            onClick={() => {
              setTried(true);
              if (lengthError !== null) return;
              onConfirm();
            }}
            data-testid="btn-confirm-name"
          >
            帶牠回家 ♥
          </button>
        </div>
      </div>
    </div>
  );
}
