/**
 * 貓砂盆規則純函式（PRD v2.1.41 §8.C.5）。
 *
 * 只處理累計、排程、入盆、清理與呈現；不改變需求、心情、健康、積分或照顧紀錄，不使用隨機數。
 * 所有函式皆不修改輸入。Care Pause 期間不入盆由呼叫端負責。
 */
import type {
  LitterBoxLevel,
  LitterBoxState,
  LitterBoxUsedEvent,
  LitterKind,
  PendingLitter,
  PetNeeds,
  PetState,
  PetViewModelLitterBox,
} from '@shinuan/contracts';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';
import { createInitialLitterBox, LITTER_BOX_CONSTANTS } from './constants';

const { TIME_EPSILON_MS, VALUE_EPSILON } = TIME_ENGINE_CONSTANTS;
const { PEE_THRESHOLD, POOP_THRESHOLD, PEE_DELAY_MS, POOP_DELAY_MS, MAX_COUNT, MAX_PENDING, OVERDUE_MS } = LITTER_BOX_CONSTANTS;

export function litterBoxOf(pet: Pick<PetState, 'litterBox'>): LitterBoxState {
  return pet.litterBox ?? createInitialLitterBox();
}

/** 依 `dueAt` 由小到大，同時間先小便後大便。 */
function comparePending(a: PendingLitter, b: PendingLitter): number {
  if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt;
  if (a.kind === b.kind) return 0;
  return a.kind === 'pee' ? -1 : 1;
}

function digest(accumulated: number, threshold: number): { readonly times: number; readonly rest: number } {
  let times = 0;
  let rest = accumulated;
  while (rest >= threshold - VALUE_EPSILON) {
    rest = Math.max(0, rest - threshold);
    times += 1;
  }
  return { times, rest };
}

/**
 * 記錄一次吃喝：以套用上下限後的實際增加量累計，達門檻時排入如廁；
 * 排程已滿時照扣累計但不再排入。
 * 飽食與水分都沒有增加時原樣回傳。
 */
export function recordIntake(pet: PetState, before: PetNeeds, after: PetNeeds, eatenAt: number): PetState {
  const drunk = Math.max(0, after.hydration - before.hydration);
  const eaten = Math.max(0, after.hunger - before.hunger);
  if (drunk === 0 && eaten === 0) return pet;

  const box = litterBoxOf(pet);
  const pee = digest(box.bladder + drunk, PEE_THRESHOLD);
  const poop = digest(box.bowel + eaten, POOP_THRESHOLD);
  const schedule = (kind: LitterKind, times: number, dueAt: number): PendingLitter[] =>
    Array.from({ length: times }, () => Object.freeze({ kind, dueAt }));
  const pending =
    pee.times + poop.times === 0
      ? box.pending
      : Object.freeze(
          [
            ...box.pending,
            ...[...schedule('pee', pee.times, eatenAt + PEE_DELAY_MS), ...schedule('poop', poop.times, eatenAt + POOP_DELAY_MS)].slice(
              0,
              Math.max(0, MAX_PENDING - box.pending.length),
            ),
          ].sort(comparePending),
        );
  return Object.freeze({
    ...pet,
    litterBox: Object.freeze({ ...box, bladder: pee.rest, bowel: poop.rest, pending }),
  });
}

export interface SettleLitterResult {
  /** 沒有到期項目時為原物件。 */
  readonly pet: PetState;
  readonly events: readonly LitterBoxUsedEvent[];
}

/** 將 `now`（含）以前到期的如廁依序移入貓砂盆；事件時間為各自的 `dueAt`。 */
export function settleLitterAt(pet: PetState, now: number): SettleLitterResult {
  const box = pet.litterBox;
  if (box === undefined) return { pet, events: [] };
  const isDue = (entry: PendingLitter): boolean => entry.dueAt <= now + TIME_EPSILON_MS;
  const due = box.pending.filter(isDue).sort(comparePending);
  const first = due[0];
  if (first === undefined) return { pet, events: [] };

  const countOf = (kind: LitterKind): number => due.filter((entry) => entry.kind === kind).length;
  return {
    pet: Object.freeze({
      ...pet,
      litterBox: Object.freeze({
        ...box,
        pee: Math.min(MAX_COUNT, box.pee + countOf('pee')),
        poop: Math.min(MAX_COUNT, box.poop + countOf('poop')),
        dirtySince: box.dirtySince ?? first.dueAt,
        pending: Object.freeze(box.pending.filter((entry) => !isDue(entry))),
      }),
    }),
    events: due.map((entry) => Object.freeze({ type: 'LitterBoxUsed' as const, timestamp: entry.dueAt, kind: entry.kind })),
  };
}

/** 清空貓砂盆；累計與尚未到時間的如廁不變。盆已乾淨時回傳 `null`。 */
export function cleanLitterBox(box: LitterBoxState): LitterBoxState | null {
  if (box.pee === 0 && box.poop === 0) return null;
  return Object.freeze({ ...box, pee: 0, poop: 0, dirtySince: null });
}

/** 解除 Care Pause：排程與變髒時間同步順延暫停時長。 */
export function postponeLitterBox(box: LitterBoxState, pausedMs: number): LitterBoxState {
  return Object.freeze({
    ...box,
    dirtySince: box.dirtySince === null ? null : box.dirtySince + pausedMs,
    pending: Object.freeze(box.pending.map((entry) => Object.freeze({ ...entry, dueAt: entry.dueAt + pausedMs }))),
  });
}

function levelOf(box: LitterBoxState): LitterBoxLevel {
  if (box.pee > 0) return box.poop > 0 ? 'both' : 'pee';
  return box.poop > 0 ? 'poop' : 'clean';
}

/** 投影貓砂盆呈現狀態；Care Pause 期間以暫停起點判斷是否太久沒清。 */
export function projectLitterBoxView(pet: PetState, updatedAt: number): PetViewModelLitterBox {
  const box = litterBoxOf(pet);
  const now = pet.isCarePaused ? pet.lastSimulatedAt : Math.max(updatedAt, pet.lastSimulatedAt);
  return Object.freeze({
    pee: box.pee,
    poop: box.poop,
    level: levelOf(box),
    overdue: box.dirtySince !== null && now - box.dirtySince >= OVERDUE_MS,
  });
}
