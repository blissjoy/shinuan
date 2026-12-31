/**
 * 目前這隻貓的合成結果跨啟動保存（SHINUAN-HOME-LIFE-01 B-2）。
 *
 * 圖檔本來就由原生端寫在 App 快取目錄，這裡只另存一份清單：識別鍵、檔名、大小與雜湊。
 * 下次啟動時識別鍵相同且每個檔案都核對無誤才重用；清單只有一份，換貓、重置或核對不過就作廢並刪檔。
 * 任何儲存或讀檔失敗都只寫警告並退回重新合成，不影響畫面。
 *
 * 純 TS，不 import react-native；儲存、讀檔與刪檔由外部注入。
 */
import type { CodecTarget } from '../native/png-codec-core';

/**
 * 合成程式版本。原生合成程式的輸出改變時必須加一，否則使用者會繼續看到舊圖；
 * `test/stage-cache-version.test.ts` 會在合成原始碼改變時提醒。
 */
export const COMPOSE_CODE_VERSION = 1;

export const STAGE_CACHE_STORAGE_KEY = 'shinuan.stage-cache.v1';

export interface CachedFile {
  readonly uri: string;
  readonly size: number;
  readonly hash: string;
}

export interface CachedSideFile extends CachedFile {
  readonly slot: string;
}

export interface CachedStage {
  readonly slots: readonly CachedFile[];
  readonly sideSlots: readonly CachedSideFile[];
}

interface CachedCard extends CachedFile {
  readonly key: string;
}

interface Manifest extends CachedStage {
  readonly key: string;
  readonly card: CachedCard | null;
  /** 不屬於這一組、下次啟動要刪掉的檔案。 */
  readonly stale: { readonly slot: readonly string[]; readonly card: readonly string[] };
}

export interface StageCacheDeps {
  readonly storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  readonly readFile: (target: CodecTarget, fileName: string) => Promise<ArrayBuffer>;
  readonly removeFile: (target: CodecTarget, fileName: string) => Promise<void>;
  readonly warn: (message: string, error: unknown) => void;
}

export const fileNameOf = (uri: string): string => uri.slice(uri.lastIndexOf('/') + 1);

/** 檔案雜湊：每 4 位元組一次，只用來發現缺損，不作安全用途。 */
export function hashFile(data: ArrayBuffer): string {
  let h = 0x811c9dc5;
  const words = new Uint32Array(data, 0, data.byteLength >>> 2);
  for (let i = 0; i < words.length; i++) {
    h = Math.imul(h ^ words[i]!, 0x01000193);
    h ^= h >>> 15;
  }
  for (const b of new Uint8Array(data, words.byteLength)) h = Math.imul(h ^ b, 0x01000193);
  return (h >>> 0).toString(16);
}

/** 文字的 53 位元指紋（cyrb53）。 */
function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** 全部素材的檔名與內容雜湊合成一個指紋，只算一次；任何一張沒有雜湊就回 `null`（不保存，每次重新合成）。 */
export function createAssetTag(assets: () => Readonly<Record<string, number>>, hashOf: (id: number) => unknown): () => string | null {
  let tag: string | null | undefined;
  return () => {
    if (tag !== undefined) return tag;
    const parts: string[] = [];
    for (const [file, id] of Object.entries(assets()).sort(([x], [y]) => (x < y ? -1 : 1))) {
      const hash = hashOf(id);
      if (typeof hash !== 'string' || hash === '') return (tag = null);
      parts.push(`${file}:${hash}`);
    }
    return (tag = hashText(parts.join('|')));
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isFile = (v: unknown): v is CachedFile & Record<string, unknown> =>
  isRecord(v) && typeof v.uri === 'string' && typeof v.size === 'number' && typeof v.hash === 'string';
const isNames = (v: unknown): v is string[] => Array.isArray(v) && v.every((n) => typeof n === 'string');

function parseManifest(text: string | null): Manifest | null {
  if (text === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  const ok =
    isRecord(v) &&
    typeof v.key === 'string' &&
    Array.isArray(v.slots) && v.slots.length > 0 && v.slots.every(isFile) &&
    Array.isArray(v.sideSlots) && v.sideSlots.every((s) => isFile(s) && typeof s.slot === 'string') &&
    (v.card === null || (isFile(v.card) && typeof v.card.key === 'string')) &&
    isRecord(v.stale) && isNames(v.stale.slot) && isNames(v.stale.card);
  return ok ? (v as unknown as Manifest) : null;
}

const slotNames = (m: CachedStage): string[] => [...m.slots, ...m.sideSlots].map((f) => fileNameOf(f.uri));

export class StageCacheStore {
  private readonly deps: StageCacheDeps;
  private manifest: Manifest | null = null;
  /** 每次作廢加一；進行中的存檔以此得知自己已過期。 */
  private generation = 0;
  /** 儲存讀寫依序執行，作廢不會被較早的存檔蓋回去。 */
  private writes: Promise<void> = Promise.resolve();
  private stageSave: Promise<void> = Promise.resolve();
  /** 槽位檔名 → 仍在使用它的圖組數。 */
  private readonly owners = new Map<string, number>();
  /** 本次執行存過的檔案；換成別組後即為舊檔。 */
  private readonly seen = { slot: new Set<string>(), card: new Set<string>() };

  constructor(deps: StageCacheDeps) {
    this.deps = deps;
  }

  /** 啟動時、寫入任何圖檔之前呼叫一次：留下清單內的檔案、刪掉舊檔；沒有可用清單就用 `clearAll` 全清。 */
  async start(clearAll: () => Promise<void>): Promise<void> {
    let found: Manifest | null = null;
    try {
      found = parseManifest(await this.deps.storage.getItem(STAGE_CACHE_STORAGE_KEY));
    } catch (e) {
      this.deps.warn('讀取合成快取清單失敗', e);
    }
    if (found !== null) {
      try {
        await Promise.all([
          ...found.stale.slot.map((n) => this.deps.removeFile('slot', n)),
          ...found.stale.card.map((n) => this.deps.removeFile('card', n)),
        ]);
        this.manifest = { ...found, stale: { slot: [], card: [] } };
        this.remember(this.manifest);
        return;
      } catch (e) {
        this.deps.warn('刪除舊的合成圖失敗，改為全部清除', e);
      }
    }
    await this.drop();
    await clearAll();
  }

  /** 識別鍵相同且檔案完好時回傳這一組；否則回 `null`。 */
  async findStage(key: string): Promise<CachedStage | null> {
    const m = this.manifest;
    if (m === null || m.key !== key) return null;
    const ok = await this.allIntact('slot', [...m.slots, ...m.sideSlots]);
    return ok && this.manifest !== null && this.manifest.key === key ? m : null;
  }

  /** 存下剛合成的一組；圖檔須仍由 {@link own} 登記使用中。 */
  saveStage(key: string, slotUris: readonly string[], side: readonly { readonly slot: string; readonly uri: string }[]): Promise<void> {
    const generation = this.generation;
    const run = async (): Promise<void> => {
      try {
        const slots = await this.describeAll('slot', slotUris);
        const sideFiles = await this.describeAll('slot', side.map((s) => s.uri));
        const sideSlots = sideFiles.map((f, i) => ({ ...f, slot: side[i]!.slot }));
        const next = { key, slots, sideSlots, card: null };
        if (generation !== this.generation || !slotNames(next).every((n) => this.owners.has(n))) return;
        this.remember(next);
        await this.write({ ...next, stale: this.staleFor(next) });
      } catch (e) {
        this.deps.warn('保存合成結果失敗，下次啟動會重新合成', e);
      }
    };
    return (this.stageSave = run());
  }

  /** 這隻貓的靜態圖；沒有或已損壞時回 `null`。 */
  async findCard(key: string): Promise<string | null> {
    const card = this.manifest?.card;
    if (!card || card.key !== key || !(await this.allIntact('card', [card]))) return null;
    return this.manifest?.card === card ? card.uri : null;
  }

  /** 把靜態圖加進目前這一組；`others` 為本次執行產生的其他卡片檔，下次啟動時刪除。 */
  async saveCard(stageKey: string, key: string, uri: string, others: readonly string[]): Promise<void> {
    await this.stageSave;
    const generation = this.generation;
    try {
      const [file] = await this.describeAll('card', [uri]);
      const m = this.manifest;
      if (generation !== this.generation || m === null || m.key !== stageKey) return;
      for (const n of others) this.seen.card.add(n);
      const next = { ...m, card: { ...file!, key } };
      this.remember(next);
      await this.write({ ...next, stale: this.staleFor(next) });
    } catch (e) {
      this.deps.warn('保存靜態圖失敗，下次啟動不會先顯示', e);
    }
  }

  /** 清單作廢並刪掉沒人使用的檔案；仍在使用的槽位由最後一個使用者釋放時刪除。`cardsInUse` 內的卡片不刪。 */
  async invalidate(cardsInUse: ReadonlySet<string> = new Set()): Promise<void> {
    const m = this.manifest;
    this.manifest = null;
    this.generation += 1;
    // 先作廢清單再刪檔：中途被結束時，下次啟動看不到清單就會全清。
    await this.drop();
    if (m === null) return;
    const card = m.card === null ? null : fileNameOf(m.card.uri);
    await Promise.all([
      ...slotNames(m).filter((n) => !this.owners.has(n)).map((n) => this.remove('slot', n)),
      ...(card !== null && !cardsInUse.has(card) ? [this.remove('card', card)] : []),
    ]);
  }

  own(names: readonly string[]): void {
    for (const n of names) this.owners.set(n, (this.owners.get(n) ?? 0) + 1);
  }

  /** 圖組釋放時逐檔呼叫；回傳該檔是否可以刪除。 */
  disown(name: string): boolean {
    const left = (this.owners.get(name) ?? 1) - 1;
    if (left > 0) this.owners.set(name, left);
    else this.owners.delete(name);
    return left <= 0 && !(this.manifest !== null && slotNames(this.manifest).includes(name));
  }

  /** 這張卡片檔是否屬於目前保存的一組。 */
  keepsCard(name: string): boolean {
    const card = this.manifest?.card;
    return card ? fileNameOf(card.uri) === name : false;
  }

  private async write(m: Manifest): Promise<void> {
    this.manifest = m;
    try {
      await this.enqueue(() => (this.manifest === m ? this.deps.storage.setItem(STAGE_CACHE_STORAGE_KEY, JSON.stringify(m)) : Promise.resolve()));
    } catch (e) {
      // 舊清單可能還在儲存裡，內容已對不上現在的檔案
      if (this.manifest === m) await this.drop();
      throw e;
    }
  }

  private drop(): Promise<void> {
    return this.enqueue(() => this.deps.storage.removeItem(STAGE_CACHE_STORAGE_KEY)).catch((e: unknown) => this.deps.warn('刪除合成快取清單失敗', e));
  }

  private enqueue(op: () => Promise<void>): Promise<void> {
    const p = this.writes.then(op);
    this.writes = p.catch(() => undefined);
    return p;
  }

  private remember(m: CachedStage & { readonly card: CachedCard | null }): void {
    for (const n of slotNames(m)) this.seen.slot.add(n);
    if (m.card) this.seen.card.add(fileNameOf(m.card.uri));
  }

  private staleFor(m: CachedStage & { readonly card: CachedCard | null }): Manifest['stale'] {
    const slots = new Set(slotNames(m));
    const card = m.card === null ? null : fileNameOf(m.card.uri);
    return { slot: [...this.seen.slot].filter((n) => !slots.has(n)), card: [...this.seen.card].filter((n) => n !== card) };
  }

  private async remove(target: CodecTarget, name: string): Promise<void> {
    try {
      await this.deps.removeFile(target, name);
    } catch (e) {
      this.deps.warn(`合成圖刪除失敗 ${name}`, e);
    }
  }

  /** 逐檔讀取，避免一次把整組圖放進記憶體。 */
  private async describeAll(target: CodecTarget, uris: readonly string[]): Promise<CachedFile[]> {
    const out: CachedFile[] = [];
    for (const uri of uris) {
      const data = await this.deps.readFile(target, fileNameOf(uri));
      out.push({ uri, size: data.byteLength, hash: hashFile(data) });
    }
    return out;
  }

  private async allIntact(target: CodecTarget, files: readonly CachedFile[]): Promise<boolean> {
    for (const f of files) {
      try {
        const data = await this.deps.readFile(target, fileNameOf(f.uri));
        if (data.byteLength !== f.size || hashFile(data) !== f.hash) return false;
      } catch {
        return false;
      }
    }
    return true;
  }
}
