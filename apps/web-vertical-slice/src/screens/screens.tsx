/**
 * 各畫面（只負責顯示與點擊；流程狀態由 App 透過 `@shinuan/adoption-flow` 派發）。
 * 不 import `@shinuan/cat-rive-web`／`@rive-app/webgl2`（Q3 規則①）；Rive 一律經由 `RiveStage`。
 */
import { useEffect, useState } from 'react';
import type { KittenView } from '@shinuan/adoption-flow';
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
import homeBgNightUrl from '../../../../assets/scene/backgrounds/room_bg__cozy_night.png?url';
import kibble from '../../../../assets/scene/props/prop_kibble_bowl.png?url';
import water from '../../../../assets/scene/props/prop_water_bowl.png?url';
import heart from '../../../../assets/scene/status-icons/icon_heart.png?url';
import sleepIcon from '../../../../assets/scene/status-icons/icon_sleep_zzz.png?url';
import ball from '../../../../assets/scene/status-icons/icon_ball.png?url';
import homeBgDayUrl from '../../../../assets/scene/backgrounds/room_bg__warm_day.png?url';
import { Button } from '../components/ui';
import { RiveStage, type HomeCatAction } from '../rive-stage/RiveStage';
import { pairClass } from '../view-model/ui-tokens';

// ---------------------------------------------------------------------------
// 佔位頁
// ---------------------------------------------------------------------------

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
// Home（只播 idle；Q2）
// ---------------------------------------------------------------------------

/** 圖示顯示時長：pet／eat／water 依 Game Core 互動時長；back、tail、belly_roll 無對應常數，維持 2000 ms（留 #325）。 */
function cueDurationMs(action: HomeCatAction): number {
  switch (action) {
    case 'pet': return BEHAVIOR_CONSTANTS.INTERACTION_DURATION_PET_MS;
    case 'eat': return BEHAVIOR_CONSTANTS.INTERACTION_DURATION_EAT_MS;
    case 'water': return BEHAVIOR_CONSTANTS.INTERACTION_DURATION_WATER_MS;
    default: return 2000;
  }
}

export function HomeScreen({ name, kitten, onShop, onSettings }: { name: string; kitten: KittenView; onShop: () => void; onSettings: () => void }): React.JSX.Element {
  const [sleeping, setSleeping] = useState(false);
  const [cmd, setCmd] = useState<{ readonly seq: number; readonly action: HomeCatAction } | null>(null);
  const [cue, setCue] = useState<string | null>(null);
  useEffect(() => {
    if (!cmd || cmd.action === 'idle') { setCue(null); return; }
    const icons = { sleep: sleepIcon, pet: heart, back: heart, tail: ball, belly_roll: heart, eat: kibble, water };
    setCue(icons[cmd.action]);
    if (cmd.action === 'sleep') return;
    const timer = window.setTimeout(() => setCue(null), cueDurationMs(cmd.action));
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
