/**
 * CLI 顯示用文字整形（SHINUAN-S4-02）。只格式化 game-core 回傳之狀態、事件與 PetViewModel，不含任何遊戲規則判定。
 */
import type { AdoptionLitter, Clock, FoodCatalogItem, GameEvent, GameState, PetViewModel } from '@shinuan/contracts';
import { getLocalDateForTimeEngine, getLocalTimeOfDayMs, type GameEngineCommandOutcome } from '@shinuan/game-core';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function fixed(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** 本地時間字串 `YYYY-MM-DD HH:mm:ss`（本地日期與當日毫秒數由 game-core 換算）。 */
export function formatLocal(utcMs: number, timezoneOffsetMinutes: number): string {
  const tod = Math.floor(getLocalTimeOfDayMs(utcMs, timezoneOffsetMinutes));
  const time = `${pad2(Math.floor(tod / MS_PER_HOUR))}:${pad2(Math.floor((tod % MS_PER_HOUR) / MS_PER_MINUTE))}:${pad2(Math.floor((tod % MS_PER_MINUTE) / 1000))}`;
  return `${getLocalDateForTimeEngine(utcMs, timezoneOffsetMinutes)} ${time}`;
}

export function describeStatus(state: GameState, viewModel: PetViewModel, clock: Clock): string[] {
  const { pet } = state;
  const tz = clock.getTimezoneOffsetMinutes();
  const inventory = Object.entries(pet.inventory)
    .map(([id, count]) => `${id}×${count}`)
    .join(', ');
  const b = viewModel.behavior;
  return [
    `[時間] ${formatLocal(clock.now(), tz)}（最後結算 ${formatLocal(pet.lastSimulatedAt, tz)}）`,
    `[貓咪] ${pet.name}（${pet.id}）飽食 ${fixed(pet.needs.hunger)}／水分 ${fixed(pet.needs.hydration)}／心情 ${fixed(pet.needs.mood)}／健康 ${fixed(pet.health)}`,
    `[狀態] ${pet.recoveryState}${pet.isCarePaused ? '（照護暫停中）' : ''}｜積分 ${pet.coins}｜背包 ${inventory === '' ? '（空）' : inventory}`,
    `[人格] 親人 ${pet.basePersonality.affection}／慵懶 ${pet.basePersonality.laziness}／傲嬌 ${pet.basePersonality.tsundere}／好奇 ${pet.basePersonality.curiosity}`,
    `[行為] ${b.animationId}｜尾巴 ${b.tailState}｜圖示 ${b.iconIds.length === 0 ? '-' : b.iconIds.join('+')}｜音效 ${b.soundId ?? '-'}｜${b.durationMs}ms${viewModel.display.isSleeping ? '｜睡眠中' : ''}`,
  ];
}

export function describeEvents(events: readonly GameEvent[]): string[] {
  if (events.length === 0) return [];
  const parts = events.map((e) => {
    switch (e.type) {
      case 'CoinsChanged':
        return `CoinsChanged(${e.delta >= 0 ? '+' : ''}${e.delta} ${e.reason})`;
      case 'CommandRejected':
        return `CommandRejected(${e.commandType} ${e.reason})`;
      case 'CommandExecuted':
        return `CommandExecuted(${e.commandType})`;
      case 'RecoveryStateChanged':
        return `RecoveryStateChanged(${e.from}->${e.to})`;
      case 'BehaviorDecided':
        return `BehaviorDecided(${e.decision.animationId})`;
      case 'DayRolledOver':
        return `DayRolledOver(${e.toLocalDate})`;
      case 'CarePauseToggled':
        return `CarePauseToggled(${e.enabled ? 'on' : 'off'})`;
      default:
        return e.type;
    }
  });
  return [`[事件] ${parts.join(' ➔ ')}`];
}

export function describeOutcomes(outcomes: readonly GameEngineCommandOutcome[]): string[] {
  return outcomes.map((o) => {
    const flags = [o.inNegativeCooldown ? '負面冷卻中' : null, o.recordedToMemory ? '已寫入記憶' : null].filter((f) => f !== null);
    const status = o.status === 'executed' ? '已執行' : o.status === 'rejected' ? `遭拒（${o.reason ?? ''}）` : '已忽略（時鐘回撥）';
    return `[指令] ${o.command.type} ${status}${flags.length > 0 ? `｜${flags.join('、')}` : ''}`;
  });
}

export function describeShop(items: readonly FoodCatalogItem[]): string[] {
  return [
    '[商店] 上架商品：',
    ...items.map(
      (item) =>
        `  ${item.itemId}｜${item.vendorInfo.name}｜${item.gameBalance.category}｜${item.gameBalance.price} 積分｜效果 飽食 ${item.gameBalance.gameEffect.hunger} 水分 ${item.gameBalance.gameEffect.hydration} 心情 ${item.gameBalance.gameEffect.mood}`,
    ),
  ];
}

export function describeLitter(litter: AdoptionLitter, reused: boolean): string[] {
  return [
    `[一胎] ${litter.litterSeed}（${litter.litterSize} 隻${reused ? '，沿用目前一胎' : ''}）`,
    ...litter.kittens.map(
      (k) =>
        `  #${k.kittenIndex} ${k.genetics.gender ?? '-'}｜${k.genetics.appearance.coatPattern}｜${k.geneticsSummaryTags.join('、') || '-'}｜${k.hasHiddenQuirks ? '藏有小怪癖' : '無小怪癖'}`,
    ),
    '  使用 adopt pick <序號> <名字> 領養。',
  ];
}
