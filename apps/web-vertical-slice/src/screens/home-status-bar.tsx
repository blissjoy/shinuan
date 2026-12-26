/** 首頁狀態列與展開面板（#380）；數值與顏色由 @shinuan/pet-session 換算，本檔只負責畫面。 */
import type { CSSProperties } from 'react';
import {
  HOME_STAGE_MAX_WIDTH,
  HOME_STATUS_COLORS,
  HOME_STATUS_ICON_RECT,
  formatStreakLine,
  homeStatus,
  homeStatusLabel,
  type HomeCareView,
  type HomeStatusItem,
  type NeedsAndCoins,
} from '@shinuan/pet-session';
import coinsUrl from '../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png?url';
import fish from '../../../../assets/scene/status-icons/icon_fish.png?url';
import heart from '../../../../assets/scene/status-icons/icon_heart.png?url';
import hospital from '../../../../assets/scene/status-icons/icon_hospital.png?url';
import water from '../../../../assets/scene/status-icons/icon_water.png?url';
import { pairClass } from '../view-model/ui-tokens';

const ICON_URLS: Readonly<Record<HomeStatusItem['icon'], string>> = { fish, water, heart, hospital };
const percent = (v: number): string => `${v * 100}%`;
const ICON_STYLE: CSSProperties = {
  left: percent(HOME_STATUS_ICON_RECT.left),
  top: percent(HOME_STATUS_ICON_RECT.top),
  width: percent(HOME_STATUS_ICON_RECT.size),
  height: percent(HOME_STATUS_ICON_RECT.size),
};

function StatusIcon({ icon }: { readonly icon: HomeStatusItem['icon'] }): React.JSX.Element {
  return <span className="home-status-icon"><img style={ICON_STYLE} src={ICON_URLS[icon]} alt="" /></span>;
}

function Meter({ item }: { readonly item: HomeStatusItem }): React.JSX.Element {
  return (
    <span className="home-status-track" style={{ backgroundColor: HOME_STATUS_COLORS.track }}>
      <span className="home-status-fill" style={{ width: percent(item.ratio), backgroundColor: HOME_STATUS_COLORS[item.level] }} />
    </span>
  );
}

/** 面板裡一隻貓一段：第一行是名字。 */
function CatSection({ name, items }: { readonly name: string; readonly items: readonly HomeStatusItem[] }): React.JSX.Element {
  return (
    <section className="home-status-section">
      <p className="home-status-name" data-testid="adopted-name">{name}</p>
      {items.map((item) => (
        <div key={item.id} className="home-status-row">
          <StatusIcon icon={item.icon} />
          {item.name}
          <Meter item={item} />
          <span className="home-status-value">{item.value}</span>
        </div>
      ))}
    </section>
  );
}

/** 放在房間外面的上方：面板浮在房間上，按在面板上不會碰到房間裡的東西。 */
export function HomeStatusBar(props: {
  readonly name: string;
  readonly needs: NeedsAndCoins;
  readonly streak: HomeCareView['streak'] | null;
  readonly open: boolean;
  readonly onToggle: () => void;
}): React.JSX.Element {
  const { name, needs, streak, open, onToggle } = props;
  const status = homeStatus(needs);
  return (
    <div className="home-status" style={{ maxWidth: HOME_STAGE_MAX_WIDTH }}>
      <button type="button" className={`home-status-bar ${pairClass('card.text')}`} aria-label={homeStatusLabel(status)} aria-expanded={open} onClick={onToggle} data-testid="home-status">
        {status.items.map((item) => (
          <span key={item.id} className="home-status-item">
            <StatusIcon icon={item.icon} />
            <Meter item={item} />
          </span>
        ))}
        <img className="home-status-coins" src={coinsUrl} alt="" />
        {status.coins}
        <span className="home-status-arrow">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className={`home-status-panel ${pairClass('card.text')}`} data-testid="home-status-panel">
          <CatSection name={name} items={status.items} />
          {streak !== null && <p className={`home-status-streak ${pairClass('card.textSecondary')}`} data-testid="home-streak">{formatStreakLine(streak)}</p>}
        </div>
      )}
    </div>
  );
}
