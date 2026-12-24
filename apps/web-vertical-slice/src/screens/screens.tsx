/**
 * 各畫面（只負責顯示與點擊；流程狀態由 App 透過 `@shinuan/adoption-flow` 派發）。
 * 不 import `@shinuan/cat-rive-web`／`@rive-app/webgl2`（Q3 規則①）；Rive 一律經由 `RiveStage`。
 */
import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import type { KittenView } from '@shinuan/adoption-flow';
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
import {
  HOME_BACKGROUND_RECT,
  HOME_FURNITURE,
  HOME_NIGHT_TINT,
  HOME_PROPS,
  HOME_ROOM_SIZE,
  HOME_ROOM_VIEW,
  HOME_SHADOW_LAYERS,
  HOME_STAGE_MAX_WIDTH,
  catRoomRect,
  cueRoomRect,
  furnitureImageRect,
  homeBowlLevels,
  propShadowLayers,
  toStagePercent,
  visiblePropImage,
  type HomeFurnitureId,
  type HomePropImageId,
  type RoomRect,
  type ShadowLayer,
} from '@shinuan/pet-session';
import homeBgDayUrl from '../../../../assets/scene/backgrounds/room_bg__warm_day_empty.png?url';
import homeBgNightUrl from '../../../../assets/scene/backgrounds/room_bg__cozy_night_empty.png?url';
import curtain from '../../../../assets/scene/furniture/furn_curtain_linen.png?url';
import shelf from '../../../../assets/scene/furniture/furn_shelf_wood.png?url';
import plant from '../../../../assets/scene/furniture/furn_plant_potted.png?url';
import cushion from '../../../../assets/scene/furniture/furn_cushion_cream.png?url';
import rug from '../../../../assets/scene/furniture/furn_rug_woven.png?url';
import water_bowl__empty from '../../../../assets/scene/furniture/furn_water_bowl__empty.png?url';
import water_bowl__half from '../../../../assets/scene/furniture/furn_water_bowl__half.png?url';
import water_bowl__full from '../../../../assets/scene/furniture/furn_water_bowl__full.png?url';
import food_bowl__empty from '../../../../assets/scene/furniture/furn_food_bowl__empty.png?url';
import food_bowl__half from '../../../../assets/scene/furniture/furn_food_bowl__half.png?url';
import food_bowl__full from '../../../../assets/scene/furniture/furn_food_bowl__full.png?url';
import toy_ball_yarn from '../../../../assets/scene/furniture/furn_toy_ball_yarn.png?url';
import heart from '../../../../assets/scene/status-icons/icon_heart.png?url';
import sleepIcon from '../../../../assets/scene/status-icons/icon_sleep_zzz.png?url';
import ball from '../../../../assets/scene/status-icons/icon_ball.png?url';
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

const FURNITURE_URLS: Readonly<Record<HomeFurnitureId, string>> = { curtain, shelf, plant, cushion, rug };
const PROP_URLS: Readonly<Record<HomePropImageId, string>> = {
  water_bowl__empty, water_bowl__half, water_bowl__full,
  food_bowl__empty, food_bowl__half, food_bowl__full,
  toy_ball_yarn,
};
const ROOM_STYLE: CSSProperties = {
  maxWidth: HOME_STAGE_MAX_WIDTH,
  aspectRatio: `${HOME_ROOM_SIZE.width} / ${HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top}`,
};

/** 房間座標 → 舞台內的百分比定位。 */
function at(rect: RoomRect): CSSProperties {
  const { left, top, width, height } = toStagePercent(rect);
  return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
}

/** 睡覺時疊在家具或道具上的同圖剪影。 */
function NightTint({ rect, url }: { rect: RoomRect; url: string }): React.JSX.Element {
  return (
    <div
      className="home-layer home-night-tint"
      aria-hidden="true"
      style={{ ...at(rect), backgroundColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity, maskImage: `url("${url}")` }}
    />
  );
}

function Shadow({ layer }: { layer: ShadowLayer }): React.JSX.Element {
  return <div className="home-layer home-shadow" aria-hidden="true" style={{ ...at(layer.rect), backgroundColor: layer.color }} />;
}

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
  /** 表現中的動作：決定提示圖與碗的狀態。 */
  const [shown, setShown] = useState<HomeCatAction | null>(null);
  useEffect(() => {
    if (!cmd || cmd.action === 'idle') { setShown(null); return; }
    setShown(cmd.action);
    if (cmd.action === 'sleep') return;
    const timer = window.setTimeout(() => setShown(null), cueDurationMs(cmd.action));
    return () => window.clearTimeout(timer);
  }, [cmd]);
  const trigger = (action: HomeCatAction): void => {
    if (sleeping && action !== 'idle') return;
    setSleeping(action === 'sleep');
    setCmd((prev) => ({ seq: (prev?.seq ?? 0) + 1, action }));
  };
  const cue = shown === 'sleep' ? sleepIcon
    : shown === 'tail' ? ball
    : shown === 'pet' || shown === 'back' || shown === 'belly_roll' ? heart : null;
  const bowlLevels = homeBowlLevels({ sleeping, eating: shown === 'eat', drinking: shown === 'water' });
  return (
    <section className="screen home home-room" data-testid="screen-home">
      <div className="home-stage" style={ROOM_STYLE} data-testid="home-stage">
        <img className="home-layer" style={at(HOME_BACKGROUND_RECT)} src={sleeping ? homeBgNightUrl : homeBgDayUrl} alt="" aria-hidden="true" data-testid="home-bg" />
        {HOME_FURNITURE.map((f) => {
          const rect = furnitureImageRect(f);
          return (
            <Fragment key={f.id}>
              <img className="home-layer" style={at(rect)} src={FURNITURE_URLS[f.id]} alt="" aria-hidden="true" data-testid={`home-furniture-${f.id}`} />
              {sleeping && <NightTint rect={rect} url={FURNITURE_URLS[f.id]} />}
            </Fragment>
          );
        })}
        {HOME_PROPS.flatMap((p) => propShadowLayers(p).map((layer, i) => <Shadow key={`${p.id}-${i}`} layer={layer} />))}
        {HOME_PROPS.map((p) => {
          const rect = furnitureImageRect(p);
          const visible = visiblePropImage(p.id, bowlLevels);
          return (
            <div key={p.id} data-testid={`home-prop-${p.id}`} data-image={visible}>
              {/* 各狀態圖先全部載入、只切換顯示，換圖時才不會閃一下空白。 */}
              {p.images.map((image) => (
                <img key={image} className="home-layer" style={{ ...at(rect), opacity: image === visible ? 1 : 0 }} src={PROP_URLS[image]} alt="" aria-hidden="true" />
              ))}
              {sleeping && <NightTint rect={rect} url={PROP_URLS[visible]} />}
            </div>
          );
        })}
        {HOME_SHADOW_LAYERS.map((layer, i) => <Shadow key={i} layer={layer} />)}
        <div className="home-cat" style={at(catRoomRect())}>
          <RiveStage kitten={kitten} actionCommand={cmd} autonomous onStageTap={part => trigger(part === 'head' ? 'pet' : part)} />
        </div>
        {cue && <img className="home-cue" style={at(cueRoomRect(true))} alt="" aria-hidden="true" src={cue} />}
        <p className={`heading home-title ${pairClass('card.text')}`}>
          歡迎回家，<span data-testid="adopted-name">{name}</span>！
        </p>
      </div>
      <div className="home-content">
        <p className={`home-hint ${pairClass('page.text')}`} role="status">{sleeping && '請先叫醒小貓。'}</p>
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
