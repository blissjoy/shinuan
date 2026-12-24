/**
 * 已領養貓的存檔（手機與網頁共用同一份，#338）：序列化、讀取、v1→v2 遷移與 GameState 建立。
 * 不依賴平台 API；儲存一律經注入的非同步 `AsyncKeyValueStorage`。
 */
import { HOME_ANIMATION_AFTER_ADOPTION } from '@shinuan/adoption-flow';
import type { AdoptedPet, KittenView } from '@shinuan/adoption-flow';
import { adoptKnownKitten, createInitialDailyLimits, validateGameState } from '@shinuan/game-core';
import type { GameEngine } from '@shinuan/game-core';

export const ADOPTED_STORAGE_KEY = 'shinuan.vslice.adoptedCat.v1';

/** 注入式非同步鍵值儲存（手機為 AsyncStorage，網頁為 localStorage 的非同步包裝）。 */
export interface AsyncKeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface PersistedAdopted {
  readonly name: string;
  readonly kitten: KittenView;
}

export function serializeAdopted(a: PersistedAdopted): string {
  return JSON.stringify({ name: a.name, kitten: a.kitten });
}

export function parseAdopted(text: string | null): AdoptedPet | null {
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (typeof o.name !== 'string' || o.name === '') return null;
    const k = o.kitten as { kitten?: { kittenId?: unknown } } | null | undefined;
    if (typeof k !== 'object' || k === null || typeof k.kitten !== 'object' || k.kitten === null || typeof k.kitten.kittenId !== 'string') return null;
    return { name: o.name, kitten: o.kitten as KittenView, homeAnimation: HOME_ANIMATION_AFTER_ADOPTION };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// v2 存檔（#323 PR-2；D-263-33、37、38）：GameState 併入同一鍵、單次寫入
// ---------------------------------------------------------------------------

/** 外層存檔版本；鍵名仍為 `...adoptedCat.v1`（D-263-38）。與 `gameState.schemaVersion`（Game Core 版本）是兩個不同的版本號。 */
export const ADOPTED_SAVE_VERSION = 2;

/** 型別由 game-core 公開 API 推導，不新增 contracts 依賴（D-263-38）。 */
export type AdoptedGameState = ReturnType<GameEngine['getState']>;
export type AdoptedGameConfig = Parameters<typeof adoptKnownKitten>[0];

/** App 用的時鐘取樣（與 `@shinuan/adoption-flow` 的 `ClockSample` 相容的最小子集）。 */
export interface SaveClockSample {
  readonly wallMs: number;
  readonly timezoneOffsetMinutes: number;
}

export interface PersistedAdoptedV2 {
  readonly name: string;
  readonly kitten: KittenView;
  readonly gameState: AdoptedGameState;
}

/** v2 序列化：頂層 name 取 `pet.name`（唯一來源；頂層僅供舊版相容）。寫入前驗證 GameState。 */
export function serializeAdoptedV2(a: PersistedAdoptedV2): string {
  const gameState = validateGameState(a.gameState);
  return JSON.stringify({ adoptedSaveVersion: ADOPTED_SAVE_VERSION, name: gameState.pet.name, kitten: a.kitten, gameState });
}

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export type BuildGameStateResult =
  | { readonly ok: true; readonly state: AdoptedGameState; readonly quirksRebuilt: boolean }
  | { readonly ok: false; readonly reason: string };

/**
 * 由「名字＋小貓外觀」建立 GameState（新領養與舊存檔遷移共用，D-263-37）：
 * 父母 ID 取自 `kitten.kitten.genetics`；以 `adoptKnownKitten` 確定性重建，結果的 genetics／basePersonality 與存檔相符才採用重建的 quirks。
 * 不符（或查不到父母）時沿用存檔的外觀與個性、quirks 為空，只呼叫 `log`、不提示玩家。需求 100、積分 200、時間自 `sample` 起算。
 */
export function buildAdoptedGameState(
  config: AdoptedGameConfig,
  adopted: { readonly name: string; readonly kitten: KittenView },
  sample: SaveClockSample,
  log: (message: string) => void = () => undefined,
): BuildGameStateResult {
  const preview = adopted.kitten.kitten;
  const fatherId = preview.genetics.fatherPetId;
  const motherId = preview.genetics.motherPetId;
  const dailyLimits = createInitialDailyLimits(sample.wallMs, sample.timezoneOffsetMinutes);
  let built: ReturnType<typeof adoptKnownKitten> | null = null;
  if (typeof fatherId === 'string' && typeof motherId === 'string') {
    try {
      built = adoptKnownKitten(
        config,
        { dailyLimits },
        { kittenId: preview.kittenId, fatherParentId: fatherId, motherParentId: motherId, name: adopted.name },
        sample.wallMs,
      );
    } catch (e) {
      log(`adopted-save: 重建拋出例外（${e instanceof Error ? e.message : String(e)}）；沿用存檔外觀、quirks 為空`);
    }
  } else {
    log('adopted-save: 存檔缺父母 ID，無法重建隱藏特質；沿用存檔外觀、quirks 為空');
  }
  if (built !== null && built.ok) {
    const same =
      stableStringify(built.pet.genetics) === stableStringify(preview.genetics) &&
      stableStringify(built.pet.basePersonality) === stableStringify(preview.basePersonality);
    if (same) return { ok: true, state: built.state, quirksRebuilt: true };
    log('adopted-save: 重建結果與存檔的 genetics／basePersonality 不符；沿用存檔外觀、quirks 為空');
  } else if (built !== null) {
    log(`adopted-save: 重建失敗（${built.reason}）；沿用存檔外觀、quirks 為空`);
  }
  // 沿用存檔外觀：以任一預設父母取得合法 GameState 骨架，再覆寫 genetics／basePersonality／quirks。
  const parentPool = config.presetParents?.parents ?? [];
  const scaffoldFather = parentPool.find((p) => p.gender === 'male');
  const scaffoldMother = parentPool.find((p) => p.gender === 'female');
  if (scaffoldFather === undefined || scaffoldMother === undefined) return { ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE' };
  let scaffold: ReturnType<typeof adoptKnownKitten>;
  try {
    scaffold = adoptKnownKitten(
      config,
      { dailyLimits },
      { kittenId: preview.kittenId, fatherParentId: scaffoldFather.parentId, motherParentId: scaffoldMother.parentId, name: adopted.name },
      sample.wallMs,
    );
  } catch (e) {
    return { ok: false, reason: `SCAFFOLD_FAILED: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!scaffold.ok) return { ok: false, reason: scaffold.reason };
  try {
    const state = validateGameState({
      ...scaffold.state,
      pet: { ...scaffold.state.pet, genetics: preview.genetics, basePersonality: preview.basePersonality, quirks: [] },
    });
    return { ok: true, state, quirksRebuilt: false };
  } catch (e) {
    return { ok: false, reason: `INVALID_SAVED_APPEARANCE: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export type AdoptedSaveLoad =
  | { readonly kind: 'none' }
  | { readonly kind: 'corrupt' }
  /** 外層版本高於本 App 已知版本：不遷移、不覆寫。 */
  | { readonly kind: 'future'; readonly version: number }
  | { readonly kind: 'unmigratable'; readonly reason: string }
  | {
      readonly kind: 'ok';
      readonly adopted: AdoptedPet;
      readonly gameState: AdoptedGameState;
      /** 本次由 v1（或 v2 但 gameState 不可用）遷移建立。 */
      readonly migrated: boolean;
      /** 遷移後寫回 v2 失敗：以記憶體狀態繼續，呼叫端須提示「儲存失敗，請再試一次」（D-263-38）。 */
      readonly saveFailed: boolean;
    };

/** 存檔原文的判讀結果（不遷移、不寫入）。 */
export type AdoptedSaveInspection =
  | { readonly kind: 'none' }
  | { readonly kind: 'corrupt' }
  /** 外層版本高於本 App 已知版本。 */
  | { readonly kind: 'future'; readonly version: number }
  /** v1，或 v2 但 gameState 缺失／不合：須以外觀重新建立。 */
  | { readonly kind: 'legacy'; readonly adopted: AdoptedPet }
  | { readonly kind: 'ok'; readonly adopted: AdoptedPet; readonly gameState: AdoptedGameState };

/** 判讀存檔原文；先讀版本再驗內容，較新版本不會被誤判為損毀（D-263-40 (1)）。 */
export function inspectAdoptedSave(text: string | null, log: (message: string) => void = () => undefined): AdoptedSaveInspection {
  if (text === null) return { kind: 'none' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: 'corrupt' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { kind: 'corrupt' };
  const raw = parsed as Record<string, unknown>;
  const version = raw.adoptedSaveVersion;
  if (typeof version === 'number' && version > ADOPTED_SAVE_VERSION) return { kind: 'future', version };
  const adopted = parseAdopted(text);
  if (adopted === null) return { kind: 'corrupt' };
  // #323 PR-2 Codex R1：外觀與個性必須是物件，否則無法遷移，視為損毀（不寫、不拋例外）；排在 future 判斷之後，避免把較新版本存檔誤判為損毀而被覆寫。
  const preview = adopted.kitten.kitten as { readonly genetics?: unknown; readonly basePersonality?: unknown };
  if (typeof preview.genetics !== 'object' || preview.genetics === null) return { kind: 'corrupt' };
  if (typeof preview.basePersonality !== 'object' || preview.basePersonality === null) return { kind: 'corrupt' };
  if (version === ADOPTED_SAVE_VERSION && raw.gameState !== undefined) {
    try {
      const gameState = validateGameState(raw.gameState);
      if (gameState.pet.id === adopted.kitten.kitten.kittenId) return { kind: 'ok', adopted: { ...adopted, name: gameState.pet.name }, gameState };
      log('adopted-save: v2 的 pet.id 與 kittenId 不符，改以存檔外觀重新建立');
    } catch (e) {
      log(`adopted-save: v2 gameState 驗證失敗，改以存檔外觀重新建立（${e instanceof Error ? e.message : String(e)}）`);
    }
  }
  return { kind: 'legacy', adopted };
}

/**
 * 讀取領養存檔（單次讀、遷移時單次寫）。
 * 無鍵→none；解析失敗或缺 name／kittenId→corrupt；`adoptedSaveVersion` 大於 2→future；
 * v1→遷移並寫回 v2；v2 且 gameState 可驗證且 `pet.id === kittenId`→直接用；v2 但 gameState 缺失／不合→視同 v1 重新遷移（需求重置為剛領養）。
 */
export async function loadAdoptedSave(
  kv: AsyncKeyValueStorage,
  config: AdoptedGameConfig,
  sample: SaveClockSample,
  log: (message: string) => void = () => undefined,
): Promise<AdoptedSaveLoad> {
  let text: string | null;
  try {
    text = await kv.getItem(ADOPTED_STORAGE_KEY);
  } catch {
    return { kind: 'none' };
  }
  const seen = inspectAdoptedSave(text, log);
  if (seen.kind === 'ok') return { ...seen, migrated: false, saveFailed: false };
  if (seen.kind !== 'legacy') return seen;
  const adopted = seen.adopted;
  let built: BuildGameStateResult;
  try {
    built = buildAdoptedGameState(config, adopted, sample, log);
  } catch (e) {
    // #323 PR-2 Codex R1：存檔內容異常導致重建拋例外時，一律歸為 unmigratable，不讓例外逸出。
    const reason = `BUILD_THREW: ${e instanceof Error ? e.message : String(e)}`;
    log(`adopted-save: 重建拋出例外，視為無法遷移（${reason}）`);
    return { kind: 'unmigratable', reason };
  }
  if (!built.ok) return { kind: 'unmigratable', reason: built.reason };
  let saveFailed = false;
  try {
    await kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: adopted.name, kitten: adopted.kitten, gameState: built.state }));
  } catch {
    saveFailed = true;
  }
  return { kind: 'ok', adopted, gameState: built.state, migrated: true, saveFailed };
}
