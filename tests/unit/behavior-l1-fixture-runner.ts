/**
 * L1 對照案例（fixture）執行器（#323；BEHAVIOR-LAYER-CONTRACT §6.3，layer = "L1"）。
 * 讀取 `tests/fixtures/behavior-layer/l1/*.json`，先以 `parseL1Fixture` 對 JSON 做完整執行期驗證（欄位名稱與值型別），
 * 再以 Game Core `evaluateBehavior` 逐步執行並回傳實測輸出。全程不使用型別斷言；僅在 TS 端執行。
 */
import {
  createBehaviorRuntimeState,
  createSeededRandom,
  evaluateBehavior,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
} from '../../packages/game-core/src/index';
import type { BasePersonality, PetNeeds, RandomGenerator } from '../../packages/contracts/src/index';
import { makeBehaviorPet, type BehaviorPetOverrides } from '../../packages/game-core/test/behavior-helpers';

export interface L1FixtureStep {
  readonly atMs: number;
  readonly stimuli: readonly BehaviorStimulus[];
  readonly expect: Readonly<Record<string, unknown>>;
}

export interface L1Fixture {
  readonly schemaVersion: 1;
  readonly layer: 'L1';
  readonly name: string;
  readonly seed: string;
  readonly constantsRef: 'behavior-constants@1';
  readonly pet: BehaviorPetOverrides;
  /** 完整 `BehaviorRuntimeState`（契約 §6.3）。 */
  readonly runtime: BehaviorRuntimeState;
  readonly timezoneOffsetMinutes: number;
  readonly steps: readonly L1FixtureStep[];
}

type Obj = Readonly<Record<string, unknown>>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function fail(name: string, msg: string): never {
  throw new Error(`[${name}] ${msg}`);
}

function obj(name: string, v: unknown, where: string): Obj {
  if (!isObj(v)) fail(name, `${where} 必須是物件`);
  return v;
}

function onlyKeys(name: string, o: Obj, allowed: readonly string[], where: string): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(name, `${where} 不允許欄位：${k}`);
}

function num(name: string, v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(name, `${where} 必須是有限數值`);
  return v;
}

function str(name: string, v: unknown, where: string): string {
  if (typeof v !== 'string') fail(name, `${where} 必須是字串`);
  return v;
}

function numOrNull(name: string, v: unknown, where: string): number | null {
  return v === null ? null : num(name, v, where);
}

function mustBeNull(name: string, v: unknown, where: string): null {
  if (v !== null) fail(name, `${where} 目前只支援 null（非 null 之進行中行為請以前置步驟產生）`);
  return null;
}

/** 刺激：依型別逐一建構，只接受契約定義的欄位與值型別；`timestamp` 由 runner 以 `atMs` 注入。 */
function parseStimulus(name: string, raw: unknown, atMs: number): BehaviorStimulus {
  const o = obj(name, raw, 'stimulus');
  const type = o['type'];
  switch (type) {
    case 'PetCat': {
      onlyKeys(name, o, ['type', 'gesture'], 'stimulus PetCat');
      const gesture = o['gesture'];
      if (gesture === undefined) return { type, timestamp: atMs };
      if (gesture !== 'double_tap') fail(name, 'stimulus PetCat.gesture 只允許 "double_tap"');
      return { type, timestamp: atMs, gesture };
    }
    case 'PokePet':
    case 'PlayWithPet':
      onlyKeys(name, o, ['type'], `stimulus ${type}`);
      return { type, timestamp: atMs };
    case 'FeedPet':
      onlyKeys(name, o, ['type', 'itemId'], 'stimulus FeedPet');
      return { type, timestamp: atMs, itemId: str(name, o['itemId'], 'stimulus FeedPet.itemId') };
    case 'DrinkWater':
      onlyKeys(name, o, ['type', 'itemId'], 'stimulus DrinkWater');
      return o['itemId'] === undefined
        ? { type, timestamp: atMs }
        : { type, timestamp: atMs, itemId: str(name, o['itemId'], 'stimulus DrinkWater.itemId') };
    case 'TriggerLanding':
      onlyKeys(name, o, ['type', 'dropHeightRatio'], 'stimulus TriggerLanding');
      return { type, timestamp: atMs, dropHeightRatio: num(name, o['dropHeightRatio'], 'stimulus TriggerLanding.dropHeightRatio') };
    default:
      return fail(name, `未知 stimulus type：${String(type)}`);
  }
}

const NEED_KEYS = ['hunger', 'hydration', 'mood'] as const;
const PERSONALITY_KEYS = ['affection', 'laziness', 'tsundere', 'curiosity'] as const;

function parsePet(name: string, raw: unknown): BehaviorPetOverrides {
  const o = obj(name, raw, 'initial.pet');
  onlyKeys(name, o, ['needs', 'health', 'basePersonality'], 'initial.pet');
  let needs: Partial<PetNeeds> | undefined;
  if (o['needs'] !== undefined) {
    const n = obj(name, o['needs'], 'initial.pet.needs');
    onlyKeys(name, n, NEED_KEYS, 'initial.pet.needs');
    const out: { hunger?: number; hydration?: number; mood?: number } = {};
    for (const k of NEED_KEYS) if (n[k] !== undefined) out[k] = num(name, n[k], `initial.pet.needs.${k}`);
    needs = out;
  }
  let basePersonality: Partial<BasePersonality> | undefined;
  if (o['basePersonality'] !== undefined) {
    const p = obj(name, o['basePersonality'], 'initial.pet.basePersonality');
    onlyKeys(name, p, PERSONALITY_KEYS, 'initial.pet.basePersonality');
    const out: { affection?: number; laziness?: number; tsundere?: number; curiosity?: number } = {};
    for (const k of PERSONALITY_KEYS) if (p[k] !== undefined) out[k] = num(name, p[k], `initial.pet.basePersonality.${k}`);
    basePersonality = out;
  }
  const health = o['health'] === undefined ? undefined : num(name, o['health'], 'initial.pet.health');
  return {
    ...(needs !== undefined ? { needs } : {}),
    ...(health !== undefined ? { health } : {}),
    ...(basePersonality !== undefined ? { basePersonality } : {}),
  };
}

/** `BehaviorRuntimeState`：鍵集合須與 `createBehaviorRuntimeState()` 完全相同，並逐欄驗值型別。 */
function parseRuntime(name: string, raw: unknown): BehaviorRuntimeState {
  const o = obj(name, raw, 'initial.runtime');
  const expected = Object.keys(createBehaviorRuntimeState());
  onlyKeys(name, o, expected, 'initial.runtime');
  for (const k of expected) if (!(k in o)) fail(name, `initial.runtime 缺少欄位：${k}`);
  const pokes = o['pokeTimestampsMs'];
  if (!Array.isArray(pokes)) fail(name, 'initial.runtime.pokeTimestampsMs 必須是陣列');
  return {
    lastEvaluatedAt: numOrNull(name, o['lastEvaluatedAt'], 'initial.runtime.lastEvaluatedAt'),
    activeDecision: mustBeNull(name, o['activeDecision'], 'initial.runtime.activeDecision'),
    activeCategory: mustBeNull(name, o['activeCategory'], 'initial.runtime.activeCategory'),
    activePriority: mustBeNull(name, o['activePriority'], 'initial.runtime.activePriority'),
    activeVariant: mustBeNull(name, o['activeVariant'], 'initial.runtime.activeVariant'),
    activeStartedAt: numOrNull(name, o['activeStartedAt'], 'initial.runtime.activeStartedAt'),
    activeEndsAt: numOrNull(name, o['activeEndsAt'], 'initial.runtime.activeEndsAt'),
    pendingFollowUp: mustBeNull(name, o['pendingFollowUp'], 'initial.runtime.pendingFollowUp'),
    pokeTimestampsMs: pokes.map((t, i) => num(name, t, `initial.runtime.pokeTimestampsMs[${i}]`)),
    negativeCooldownEndsAt: numOrNull(name, o['negativeCooldownEndsAt'], 'initial.runtime.negativeCooldownEndsAt'),
    moderateReminderCooldownEndsAt: numOrNull(name, o['moderateReminderCooldownEndsAt'], 'initial.runtime.moderateReminderCooldownEndsAt'),
  };
}

/** 將 `JSON.parse` 結果完整驗證為 `L1Fixture`；任何未知欄位或型別不符即丟出含 fixture 名稱之錯誤。 */
export function parseL1Fixture(raw: unknown): L1Fixture {
  const o = obj('?', raw, 'fixture');
  const name = str('?', o['name'], 'name');
  onlyKeys(name, o, ['schemaVersion', 'layer', 'name', 'seed', 'constantsRef', 'initial', 'timezoneOffsetMinutes', 'steps'], 'fixture');
  if (o['schemaVersion'] !== 1) fail(name, 'schemaVersion 必須為 1');
  if (o['layer'] !== 'L1') fail(name, 'layer 必須為 "L1"');
  if (o['constantsRef'] !== 'behavior-constants@1') fail(name, 'constantsRef 必須為 "behavior-constants@1"');
  const initial = obj(name, o['initial'], 'initial');
  onlyKeys(name, initial, ['pet', 'runtime'], 'initial');
  const steps = o['steps'];
  if (!Array.isArray(steps) || steps.length === 0) fail(name, 'steps 必須是非空陣列');
  return {
    schemaVersion: 1,
    layer: 'L1',
    name,
    seed: str(name, o['seed'], 'seed'),
    constantsRef: 'behavior-constants@1',
    pet: parsePet(name, initial['pet']),
    runtime: parseRuntime(name, initial['runtime']),
    timezoneOffsetMinutes: num(name, o['timezoneOffsetMinutes'], 'timezoneOffsetMinutes'),
    steps: steps.map((s, i): L1FixtureStep => {
      const step = obj(name, s, `steps[${i}]`);
      onlyKeys(name, step, ['atMs', 'input', 'expect'], `steps[${i}]`);
      const atMs = num(name, step['atMs'], `steps[${i}].atMs`);
      const input = obj(name, step['input'], `steps[${i}].input`);
      onlyKeys(name, input, ['stimuli'], `steps[${i}].input`);
      const stimuli = input['stimuli'];
      if (!Array.isArray(stimuli)) fail(name, `steps[${i}].input.stimuli 必須是陣列`);
      return {
        atMs,
        stimuli: stimuli.map((x) => parseStimulus(name, x, atMs)),
        expect: obj(name, step['expect'], `steps[${i}].expect`),
      };
    }),
  };
}

/** 執行單一（已驗證）案例，回傳每步實測之 `expect` 形狀。 */
export function runL1Fixture(fx: L1Fixture): Record<string, unknown>[] {
  const base = createSeededRandom(fx.seed);
  let draws = 0;
  const rng: RandomGenerator = {
    next: () => {
      draws += 1;
      return base.next();
    },
  };
  const pet = makeBehaviorPet(fx.pet);
  let state: BehaviorRuntimeState = fx.runtime;
  return fx.steps.map((step) => {
    const r = evaluateBehavior({ state, pet, now: step.atMs, timezoneOffsetMinutes: fx.timezoneOffsetMinutes, rng, stimuli: step.stimuli });
    state = r.state;
    return {
      animationId: r.decision.animationId,
      tailState: r.decision.tailState,
      iconIds: [...r.decision.iconIds],
      soundId: r.decision.soundId,
      durationMs: r.decision.durationMs,
      priority: r.priority,
      changed: r.changed,
      negativeTriggered: r.negativeTriggered,
      endsAt: r.endsAt,
      rngDraws: draws,
    };
  });
}
