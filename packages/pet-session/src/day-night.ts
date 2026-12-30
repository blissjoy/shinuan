/**
 * 窗外日夜（D-HL-06、D-HL-21）：依裝置時區代表城市的當地日出日落，與貓睡醒無關。
 * 查不到時區或時區與裝置時差不符時，改用 06:00～18:00。不需權限、不連網。
 *
 * 現在時間、時區名稱、時差、計時器與前景狀態都由呼叫端注入，本檔不讀系統時間。
 * 日出日落採 NOAA 的太陽位置近似式，地平線下 0.833 度（含大氣折射與日面半徑）。
 */
import type { TickerAppState } from './foreground-ticker';
import { ZONE_ALIASES, ZONE_COORDS } from './zone-coords';

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const RAD = Math.PI / 180;
/** 算不出日出日落時，白天為 06:00（含）～18:00（不含）。 */
export const DAY_START_MS = 6 * HOUR_MS;
export const NIGHT_START_MS = 18 * HOUR_MS;
/** 最久多久重看一次時間；使用者改時間、換時區或日光節約切換時，最多晚這麼久。 */
export const DAY_NIGHT_RECHECK_MS = 60_000;

/** 固定時段的判斷；傳入當地時間自 00:00 起的毫秒數。 */
export function isNightAt(msOfDay: number): boolean {
  return msOfDay < DAY_START_MS || msOfDay >= NIGHT_START_MS;
}

/** 固定時段下，到下一個日夜交界還有幾毫秒，恆大於 0。 */
export function msUntilDayNightChange(msOfDay: number): number {
  if (msOfDay < DAY_START_MS) return DAY_START_MS - msOfDay;
  if (msOfDay < NIGHT_START_MS) return NIGHT_START_MS - msOfDay;
  return DAY_MS + DAY_START_MS - msOfDay;
}

export interface ZoneLocation {
  readonly latitude: number;
  readonly longitude: number;
}

let zones: Map<string, ZoneLocation> | null = null;

/** 時區代表城市的經緯度；舊名稱也查得到，查無回傳 null。 */
export function zoneLocation(timeZone: string): ZoneLocation | null {
  if (zones === null) {
    zones = new Map();
    for (const row of ZONE_COORDS.split(';')) {
      const [name, lat, lon] = row.split(',');
      if (name && lat && lon) zones.set(name, { latitude: Number(lat), longitude: Number(lon) });
    }
    for (const row of ZONE_ALIASES.split(';')) {
      const [alias, name] = row.split('>');
      const target = name ? zones.get(name) : undefined;
      if (alias && target) zones.set(alias, target);
    }
  }
  return zones.get(timeZone) ?? null;
}

/** 該時區在指定時刻的時差（UTC 以東為正，分鐘）；執行環境不認得時回傳 null。 */
function zoneOffsetMinutes(timeZone: string, epochMs: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(epochMs);
    const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
    const minutes = daysFromCivil(read('year'), read('month'), read('day')) * 1440 + (read('hour') % 24) * 60 + read('minute');
    const offset = minutes - Math.floor(epochMs / MINUTE_MS);
    return Number.isFinite(offset) ? offset : null;
  } catch {
    return null;
  }
}

/** 西曆日期換成自 1970-01-01 起的天數。 */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** 指定時刻的太陽赤緯（弧度）與均時差（分鐘）。 */
function sunAt(epochMs: number): { readonly declination: number; readonly equationOfTime: number } {
  const t = (epochMs / DAY_MS + 2440587.5 - 2451545) / 36525;
  const meanLong = (280.46646 + t * (36000.76983 + t * 0.0003032)) * RAD;
  const anomaly = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const center = Math.sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(2 * anomaly) * (0.019993 - 0.000101 * t) + Math.sin(3 * anomaly) * 0.000289;
  const node = (125.04 - 1934.136 * t) * RAD;
  const apparentLong = meanLong + (center - 0.00569 - 0.00478 * Math.sin(node)) * RAD;
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(node)) * RAD;
  const y = Math.tan(obliquity / 2) ** 2;
  const equationOfTime = 4 / RAD * (y * Math.sin(2 * meanLong) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * meanLong)
    - 0.5 * y * y * Math.sin(4 * meanLong) - 1.25 * eccentricity * eccentricity * Math.sin(2 * anomaly));
  return { declination: Math.asin(Math.sin(obliquity) * Math.sin(apparentLong)), equationOfTime };
}

/**
 * 某一天的白晝區間 [日出, 日落)，單位為 epoch 毫秒。`localNoon` 是那天當地正午。
 * 永晝回傳以太陽正午為中心的一整天，前後各多 1 分鐘（太陽正午每天會差幾十秒，相鄰兩天才接得上）；永夜回傳 null。
 */
export function daylightAround(location: ZoneLocation, localNoon: number): { readonly sunrise: number; readonly sunset: number } | null {
  const noonOn = (at: number): number => {
    const minutes = 720 - 4 * location.longitude - sunAt(at).equationOfTime;
    const offset = minutes * MINUTE_MS;
    return Math.round((localNoon - offset) / DAY_MS) * DAY_MS + offset;
  };
  const latitude = location.latitude * RAD;
  /** 日出或日落離太陽正午的毫秒數；0 為永夜，半天為永晝。 */
  const halfDay = (at: number): number => {
    const { declination } = sunAt(at);
    const cos = (Math.cos(90.833 * RAD) - Math.sin(latitude) * Math.sin(declination)) / (Math.cos(latitude) * Math.cos(declination));
    return Math.acos(Math.min(1, Math.max(-1, cos))) / RAD * 4 * MINUTE_MS;
  };
  const noon = noonOn(localNoon);
  const rough = halfDay(noon);
  if (rough === 0) return null;
  if (rough >= DAY_MS / 2) return { sunrise: noon - DAY_MS / 2 - MINUTE_MS, sunset: noon + DAY_MS / 2 + MINUTE_MS };
  // 用事件當下的太陽位置再算一次
  const refine = (side: -1 | 1): number => {
    const at = noon + side * rough;
    return noonOn(at) + side * halfDay(at);
  };
  return { sunrise: refine(-1), sunset: refine(1) };
}

export interface DayNightInput {
  readonly epochMs: number;
  /** 裝置目前的時差（UTC 以東為正，分鐘）。 */
  readonly offsetMinutes: number;
  /** 裝置的 IANA 時區名稱；取不到時不填。 */
  readonly timeZone?: string | undefined;
}

export interface DayNightState {
  readonly night: boolean;
  /** 到下一個日出、日落（或固定時段交界）的毫秒數，恆大於 0；算不出下一個時為一天。 */
  readonly msUntilChange: number;
}

export function dayNightAt({ epochMs, offsetMinutes, timeZone }: DayNightInput): DayNightState {
  const local = epochMs + offsetMinutes * MINUTE_MS;
  const day = Math.floor(local / DAY_MS);
  const location = timeZone ? zoneLocation(timeZone) : null;
  if (!location || zoneOffsetMinutes(timeZone!, epochMs) !== offsetMinutes) {
    const msOfDay = local - day * DAY_MS;
    return { night: isNightAt(msOfDay), msUntilChange: msUntilDayNightChange(msOfDay) };
  }
  let night = true;
  let next = epochMs + DAY_MS;
  // 高緯度的日落可能跨到隔天，前後一天一起看
  for (const d of [day - 1, day, day + 1]) {
    const light = daylightAround(location, d * DAY_MS + DAY_MS / 2 - offsetMinutes * MINUTE_MS);
    if (!light) continue;
    if (epochMs >= light.sunrise && epochMs < light.sunset) night = false;
    for (const edge of [light.sunrise, light.sunset]) if (edge > epochMs && edge < next) next = edge;
  }
  return { night, msUntilChange: Math.ceil(next - epochMs) };
}

export interface DayNightDeps {
  /** 現在時間、時差與時區；每次都重新讀取。 */
  readonly now: () => DayNightInput;
  readonly appState: TickerAppState;
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
}

/** 日夜改變時通知；在背景時停止計時，回前景立即重看一次。回傳取消函式。 */
export function watchDayNight(deps: DayNightDeps, onNight: (night: boolean) => void): () => void {
  let timer: { readonly handle: unknown } | null = null;
  let last: boolean | null = null;
  const stop = (): void => {
    if (timer !== null) deps.clearTimer(timer.handle);
    timer = null;
  };
  const check = (): void => {
    stop();
    const { night, msUntilChange } = dayNightAt(deps.now());
    timer = { handle: deps.setTimer(check, Math.min(msUntilChange, DAY_NIGHT_RECHECK_MS)) };
    if (night === last) return;
    last = night;
    onNight(night);
  };
  check();
  if (deps.appState.currentState === 'background') stop();
  const sub = deps.appState.addEventListener('change', (state) => {
    if (state === 'background') stop();
    else check();
  });
  return () => {
    stop();
    sub.remove();
  };
}
