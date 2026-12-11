/**
 * 一組槽位 PNG 檔案的引用計數擁有權（ADR-005 §6.3）。
 *
 * - 建立時引用數為 1，該參照交給建立者（`compose-service` 的 stageCache）。
 * - 每次 `mountStage` 成功建立槽位資產時各 `retain()` 一次，資產 `dispose` 時 `release()`。
 * - 計數歸零才刪除全部檔案（刪檔失敗只警告）；歸零後不可再 `retain()`。
 * - 純 TS，無平台依賴。
 */
export class SlotFileSet {
  private count = 1;
  private readonly names: readonly string[];
  private readonly remove: (fileName: string) => Promise<void>;
  private readonly warn: (message: string, error: unknown) => void;

  constructor(
    fileNames: readonly string[],
    remove: (fileName: string) => Promise<void>,
    warn: (message: string, error: unknown) => void = () => undefined,
  ) {
    this.names = [...fileNames];
    this.remove = remove;
    this.warn = warn;
  }

  get refCount(): number {
    return this.count;
  }

  get fileNames(): readonly string[] {
    return this.names;
  }

  retain(): void {
    if (this.count <= 0) throw new Error('SlotFileSet 已釋放，不可再 retain');
    this.count += 1;
  }

  release(): void {
    if (this.count <= 0) return;
    this.count -= 1;
    if (this.count > 0) return;
    for (const name of this.names) {
      let p: Promise<void>;
      try {
        p = this.remove(name);
      } catch (e) {
        this.warn(`槽位暫存刪除失敗 ${name}`, e);
        continue;
      }
      p.catch((e: unknown) => this.warn(`槽位暫存刪除失敗 ${name}`, e));
    }
  }
}
