/**
 * 各畫面（只負責顯示與點擊；流程狀態由 App 透過 `@shinuan/adoption-flow` 派發）。
 * 不 import `@shinuan/cat-rive-web`／`@rive-app/webgl2`（Q3 規則①）；Rive 一律經由 `RiveStage`。
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { KittenView, LitterView, PairingPreviewView, ParentPairView } from '@shinuan/adoption-flow';
import homeBgNightUrl from '../../../../assets/scene/backgrounds/room_bg__cozy_night.png?url';
import kibble from '../../../../assets/scene/props/prop_kibble_bowl.png?url';
import water from '../../../../assets/scene/props/prop_water_bowl.png?url';
import heart from '../../../../assets/scene/status-icons/icon_heart.png?url';
import sleepIcon from '../../../../assets/scene/status-icons/icon_sleep_zzz.png?url';
import ball from '../../../../assets/scene/status-icons/icon_ball.png?url';
import homeBgDayUrl from '../../../../assets/scene/backgrounds/room_bg__warm_day.png?url';
import { PET_NAME_MAX_LENGTH_HINT } from '../view-model/naming';
import { Button, Chip, ErrorBanner } from '../components/ui';
import { KittenCard } from '../components/KittenCard';
import { RiveStage, type HomeCatAction } from '../rive-stage/RiveStage';
import { probabilitySegments } from '../view-model/flow';
import { buildKittenCard } from '../view-model/kitten-card';
import { buildParentList, isOfferedPair, parentName, type ParentCardModel } from '../view-model/parents';
import { pairClass } from '../view-model/ui-tokens';

// ---------------------------------------------------------------------------
// 入口與佔位頁
// ---------------------------------------------------------------------------

export function EntryScreen({ onStart, onShop, onSettings, extra }: { onStart: () => void; onShop: () => void; onSettings: () => void; extra?: ReactNode }): React.JSX.Element {
  return (
    <section className="screen" data-testid="screen-entry">
      <p className={`lead ${pairClass('page.text')}`}>歡迎來到拾暖育種室！挑一對爸媽，看看會誕生哪些小寶貝。</p>
      <p className={`caption ${pairClass('page.textSecondary')}`}>瀏覽器垂直切片預覽：每一胎由即時產生的 seed 決定，診斷面板可改選固定 seed 重現結果。</p>
      {extra}
      <Button kind="primary" onClick={onStart} testId="btn-start">
        開始領養 🐾
      </Button>
      <nav className="nav-row" aria-label="其他頁面">
        <Button kind="secondary" onClick={onShop} testId="nav-shop">
          商店
        </Button>
        <Button kind="secondary" onClick={onSettings} testId="nav-settings">
          設定
        </Button>
      </nav>
    </section>
  );
}

export function PlaceholderScreen({ name, testId }: { name: string; testId: string }): React.JSX.Element {
  return (
    <section className="screen" data-testid={testId}>
      <div className={`card placeholder-card ${pairClass('card.text')}`}>
        <p className="heading">{name}（佔位頁）</p>
        <p className={pairClass('card.textSecondary')}>本頁尚未開放，將於後續任務實作。</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 選父母（F-2）
// ---------------------------------------------------------------------------

function ParentCard({ card, selected, onSelect }: { card: ParentCardModel; selected: boolean; onSelect: () => void }): React.JSX.Element {
  if (!card.selectable) {
    return (
      <div className={`parent-card locked ${pairClass('card.text')}`} data-testid={`parent-card-${card.parentId}`} data-selectable="false" aria-disabled="true">
        <span className={`lock-avatar ${pairClass('locked.text')}`}>🔒 {card.lockedLabel}</span>
        <span className="parent-name">{card.name}</span>
        <span className={`caption ${pairClass('card.textSecondary')}`}>{card.breedLabel}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`parent-card selectable ${selected ? 'selected' : ''} ${pairClass('card.text')}`}
      onClick={onSelect}
      aria-pressed={selected}
      data-testid={`parent-card-${card.parentId}`}
      data-selectable="true"
      data-selected={selected}
    >
      <Chip pair={card.gender === 'female' ? 'chip.pink' : 'chip.sky'}>{card.roleLabel}</Chip>
      {selected ? <span className={`check ${pairClass('chip.pinkStrong')}`} aria-label="已選取">✓</span> : null}
      <span className="parent-name">{card.name}</span>
      <span className={`caption ${pairClass('card.textSecondary')}`}>{card.breedLabel}</span>
    </button>
  );
}

interface SelectParentsProps {
  readonly pairs: readonly ParentPairView[];
  readonly fatherId: string | null;
  readonly motherId: string | null;
  readonly onPickFather: (id: string) => void;
  readonly onPickMother: (id: string) => void;
  readonly onNext: () => void;
  readonly extra?: ReactNode;
}

export function SelectParentsScreen({ pairs, fatherId, motherId, onPickFather, onPickMother, onNext, extra }: SelectParentsProps): React.JSX.Element {
  const list = buildParentList(pairs);
  const ready = isOfferedPair(pairs, fatherId, motherId);
  return (
    <section className="screen" data-testid="screen-select-parents">
      <p className={`caption ${pairClass('page.textSecondary')}`}>挑一隻爸爸和一隻媽媽配成一對；標示「美術製作中」的父母暫時不能選。</p>
      {extra}
      {pairs.length === 0 ? <ErrorBanner message="資料來源目前沒有可選的父母" testId="no-parents" /> : null}
      <h2 className={`heading ${pairClass('page.text')}`}>爸爸</h2>
      <div className="parent-grid" data-testid="fathers">
        {list.fathers.map((c) => (
          <ParentCard key={c.parentId} card={c} selected={c.parentId === fatherId} onSelect={() => onPickFather(c.parentId)} />
        ))}
      </div>
      <h2 className={`heading ${pairClass('page.text')}`}>媽媽</h2>
      <div className="parent-grid" data-testid="mothers">
        {list.mothers.map((c) => (
          <ParentCard key={c.parentId} card={c} selected={c.parentId === motherId} onSelect={() => onPickMother(c.parentId)} />
        ))}
      </div>
      <div className="sticky-actions">
        <Button kind="primary" onClick={onNext} disabled={!ready} testId="btn-next">
          看看寶寶會長怎樣
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 配對預覽
// ---------------------------------------------------------------------------

interface ConfirmPairingProps {
  readonly preview: PairingPreviewView;
  readonly onBirth: () => void;
  readonly birthLabel?: string | undefined;
  readonly extra?: ReactNode;
}

export function ConfirmPairingScreen({ preview, onBirth, birthLabel = '誕生這一胎 🐾', extra }: ConfirmPairingProps): React.JSX.Element {
  const segments = probabilitySegments(preview);
  return (
    <section className="screen" data-testid="screen-confirm-pairing">
      <div className="pair-row">
        <div className={`card pair-parent ${pairClass('card.text')}`}>
          <Chip pair="chip.sky">♂ 爸爸</Chip>
          <span className="parent-name" data-testid="pair-father">
            {parentName(preview.fatherParentId)}
          </span>
        </div>
        <div className={`card pair-parent ${pairClass('card.text')}`}>
          <Chip pair="chip.pink">♀ 媽媽</Chip>
          <span className="parent-name" data-testid="pair-mother">
            {parentName(preview.motherParentId)}
          </span>
        </div>
      </div>
      <h2 className={`heading ${pairClass('page.text')}`}>寶寶可能會長這樣 ✨</h2>
      <div className="prob-bar" data-testid="prob-bar" role="img" aria-label={segments.map((s) => `${s.label} ${s.pct}%`).join('，')}>
        {segments.map((s) => (
          <span key={s.key} className={`prob-seg prob-${s.colorRole}`} style={{ flexGrow: s.pct }} data-pct={s.pct} />
        ))}
      </div>
      <div className="prob-labels">
        {segments.map((s) => (
          <span key={s.key} className={`prob-label ${pairClass('page.text')}`} data-testid={`prob-${s.key}`}>
            {s.label}
            <br />
            {s.pct}%
          </span>
        ))}
      </div>
      {extra}
      <div className="sticky-actions">
        <Button kind="primary" onClick={onBirth} testId="btn-birth">
          {birthLabel}
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 一胎結果（F-5）
// ---------------------------------------------------------------------------

interface LitterProps {
  readonly litter: LitterView;
  readonly onOpen: (kittenId: string) => void;
  readonly onBack: () => void;
  /** R1：放棄這一胎、換下一胎（先出確認框）；未啟用 R1 時不傳。 */
  readonly onRedraw?: (() => void) | undefined;
  readonly extra?: ReactNode;
}

export function LitterScreen({ litter, onOpen, onBack, onRedraw, extra }: LitterProps): React.JSX.Element {
  return (
    <section className="screen" data-testid="screen-litter">
      <h2 className={`heading center ${pairClass('page.text')}`} data-testid="litter-count">
        ✨ 誕生了 {litter.kittens.length} 隻小貓！
      </h2>
      <div className="kitten-grid">
        {litter.kittens.map((k) => (
          <KittenCard key={k.kitten.kittenId} view={k} onOpen={() => onOpen(k.kitten.kittenId)} />
        ))}
      </div>
      <p className={`hint ${pairClass('sheet.text')}`}>點小貓看看牠的遺傳小知識 📖</p>
      {extra}
      <div className="sticky-actions">
        <Button kind="secondary" onClick={onBack} testId="btn-back-to-pairing">
          {onRedraw ? '回到配對預覽（保留這一胎）' : '放棄這胎，回到配對預覽'}
        </Button>
        {onRedraw ? (
          <Button kind="secondary" onClick={onRedraw} testId="btn-redraw">
            放棄這胎，再抽一胎
          </Button>
        ) : null}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 單隻小貓（Rive 舞台）
// ---------------------------------------------------------------------------

export function ViewKittenScreen({ kitten, litter, onAdopt, onSwitch }: { kitten: KittenView; litter: LitterView; onAdopt: () => void; onSwitch: (id: string) => void }): React.JSX.Element {
  const card = buildKittenCard(kitten);
  return (
    <section className="screen" data-testid="screen-view-kitten">
      <RiveStage kitten={kitten} />
      <div className={`card detail-card ${pairClass('card.text')}`}>
        <div className="detail-head">
          <Chip pair={card.genderPairId}>{card.genderLabel}</Chip>
          <span className="heading" data-testid="kitten-title">
            {card.title}
          </span>
          {card.rareLabel ? <Chip pair="chip.butter">🏅 {card.rareLabel}</Chip> : null}
        </div>
        {card.quirkLabel ? <Chip pair="chip.pink">{card.quirkLabel}</Chip> : null}
        {card.placeholderLabel ? (
          <p className={`placeholder-label ${pairClass('chip.butter')}`} data-testid="placeholder-label">
            {card.placeholderLabel}
          </p>
        ) : null}
        <p className={`caption ${pairClass('card.textSecondary')}`}>遺傳小知識</p>
        <div className="chip-row" data-testid="summary-tags">
          {card.summaryLabels.length === 0 ? <span className={pairClass('card.textSecondary')}>（沒有特別的遺傳線索）</span> : null}
          {card.summaryLabels.map((l, i) => (
            <Chip key={`${l}-${i}`} pair="chip.butter">
              {l}
            </Chip>
          ))}
        </div>
      </div>
      <div className="sibling-row" aria-label="同胎其他小貓">
        {litter.kittens.map((k) => (
          <button
            key={k.kitten.kittenId}
            type="button"
            className={`sibling ${k.kitten.kittenId === kitten.kitten.kittenId ? 'current' : ''} ${pairClass('button.secondary')}`}
            onClick={() => onSwitch(k.kitten.kittenId)}
            data-testid={`sibling-${k.kitten.kittenIndex}`}
            aria-pressed={k.kitten.kittenId === kitten.kitten.kittenId}
          >
            {k.kitten.kittenIndex + 1}
          </button>
        ))}
      </div>
      <div className="sticky-actions">
        <Button kind="primary" onClick={onAdopt} testId="btn-adopt">
          領養這隻 💕
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 命名
// ---------------------------------------------------------------------------

interface NamingProps {
  readonly kitten: KittenView;
  readonly name: string;
  readonly error: string | null;
  readonly onName: (v: string) => void;
  readonly onConfirm: () => void;
  readonly extra?: ReactNode;
}

export function NamingScreen({ kitten, name, error, onName, onConfirm, extra }: NamingProps): React.JSX.Element {
  const card = buildKittenCard(kitten);
  return (
    <section className="screen" data-testid="screen-naming">
      <p className={`lead ${pairClass('page.text')}`}>
        要帶 <strong>{card.title}</strong> 的小{card.genderLabel.includes('女') ? '女寶' : '男寶'}回家囉！幫牠取個名字吧。
      </p>
      <label className={`field ${pairClass('card.text')}`}>
        <span className="caption">名字（{PET_NAME_MAX_LENGTH_HINT}）</span>
        <input className="text-input" value={name} onChange={(e) => onName(e.target.value)} data-testid="name-input" aria-invalid={error !== null} />
      </label>
      {error ? <ErrorBanner message={error} testId="name-error" /> : null}
      {extra}
      <div className="sticky-actions">
        <Button kind="primary" onClick={onConfirm} testId="btn-confirm-name">
          就叫這個名字 🏠
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Home（只播 idle；Q2）
// ---------------------------------------------------------------------------

export function HomeScreen({ name, kitten, onShop, onSettings }: { name: string; kitten: KittenView; onShop: () => void; onSettings: () => void }): React.JSX.Element {
  const [sleeping, setSleeping] = useState(false);
  const [cmd, setCmd] = useState<{ readonly seq: number; readonly action: HomeCatAction } | null>(null);
  const [cue, setCue] = useState<string | null>(null);
  useEffect(() => {
    if (!cmd || cmd.action === 'idle') { setCue(null); return; }
    const icons = { sleep: sleepIcon, pet: heart, back: heart, tail: ball, belly_roll: heart, eat: kibble, water };
    setCue(icons[cmd.action]);
    if (cmd.action === 'sleep') return;
    const timer = window.setTimeout(() => setCue(null), 2000);
    return () => window.clearTimeout(timer);
  }, [cmd]);
  const trigger = (action: HomeCatAction): void => {
    if (sleeping && action !== 'idle') return;
    setSleeping(action === 'sleep');
    setCmd((prev) => ({ seq: (prev?.seq ?? 0) + 1, action }));
  };
  return (
    <section className="screen home home-room" data-testid="screen-home">
      <img className="home-bg" src={sleeping ? homeBgNightUrl : homeBgDayUrl} alt="" aria-hidden="true" data-testid="home-bg" />
      <div className="home-content">
        <p className={`heading center home-title ${pairClass('page.text')}`}>
          {sleeping && <span role="status">請先叫醒小貓。</span>}
          歡迎回家，<span data-testid="adopted-name">{name}</span>！
        </p>
        <div className="home-interaction">
          <RiveStage kitten={kitten} actionCommand={cmd} autonomous onStageTap={part => trigger(part === 'head' ? 'pet' : part)} />
          {cue && <img className={cmd?.action === 'eat' || cmd?.action === 'water' ? 'home-prop' : 'home-cue'} alt="" src={cue} />}
        </div>
        <div className="nav-row" role="group" aria-label="照護互動">
          <Button kind="secondary" onClick={() => trigger('pet')} testId="btn-home-pet">
            摸頭
          </Button>
          <Button kind="secondary" onClick={() => trigger('eat')} testId="btn-home-eat">
            吃飯
          </Button>
          <Button kind="secondary" onClick={() => trigger('water')} testId="btn-home-water">
            喝水
          </Button>
          <Button kind="secondary" onClick={() => trigger(sleeping ? 'idle' : 'sleep')} testId="btn-home-sleep">
            {sleeping ? '叫醒' : '趴睡'}
          </Button>
          <Button kind="secondary" onClick={() => trigger('belly_roll')} testId="btn-home-belly">
            翻肚撒嬌
          </Button>
        </div>
        <nav className="nav-row" aria-label="其他頁面">
          <Button kind="secondary" onClick={onShop} testId="nav-shop">
            商店
          </Button>
          <Button kind="secondary" onClick={onSettings} testId="nav-settings">
            設定
          </Button>
        </nav>
      </div>
    </section>
  );
}
