/**
 * 防損 JSON 存檔使用之最小檔案操作介面與 Node 內建實作（SHINUAN-S3-02；SPEC-03 設計 §3.2；PO 決策 S3-02 §1 第 1 點）。
 *
 * 僅使用 Node 內建 `node:fs/promises`，零外部 npm 依賴。抽成介面以便測試注入故障（寫入損毀、鎖定重試等）。
 */
import { constants as fsConstants } from 'node:fs';
import { copyFile, mkdir, open, readFile, rename, rm } from 'node:fs/promises';

export interface JsonStorageFileOps {
  /** 讀取 UTF-8 文字；檔案不存在回傳 `null`。 */
  readText(filePath: string): Promise<string | null>;
  /** 寫入 UTF-8 文字（無 BOM）並 `fsync` 刷入磁碟後關閉。 */
  writeTextDurable(filePath: string, text: string): Promise<void>;
  /** 複製檔案（覆寫既有目的檔）。 */
  copyFile(source: string, destination: string): Promise<void>;
  /** 僅於目的檔不存在時複製；已存在回傳 `false` 且不覆寫。 */
  copyFileIfAbsent(source: string, destination: string): Promise<boolean>;
  /** 重新命名（同資料夾內原子替換；Windows 遇鎖定可能拋 `EPERM`／`EBUSY`／`EACCES`）。 */
  rename(source: string, destination: string): Promise<void>;
  /** 刪除檔案；不存在時不報錯。 */
  removeIfExists(filePath: string): Promise<void>;
  /** 遞迴建立資料夾（已存在不報錯）。 */
  ensureDir(directory: string): Promise<void>;
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : undefined;
}

export function isFileNotFoundError(error: unknown): boolean {
  return errorCode(error) === 'ENOENT';
}

/** Windows 原子替換可重試之暫時性鎖定錯誤碼。 */
export const RETRYABLE_REPLACE_ERROR_CODES = Object.freeze(['EPERM', 'EBUSY', 'EACCES'] as const);

export function isRetryableReplaceError(error: unknown): boolean {
  const code = errorCode(error);
  return code !== undefined && (RETRYABLE_REPLACE_ERROR_CODES as readonly string[]).includes(code);
}

export const nodeJsonStorageFileOps: JsonStorageFileOps = Object.freeze({
  async readText(filePath: string): Promise<string | null> {
    try {
      return await readFile(filePath, 'utf8');
    } catch (error) {
      if (isFileNotFoundError(error)) return null;
      throw error;
    }
  },
  async writeTextDurable(filePath: string, text: string): Promise<void> {
    const handle = await open(filePath, 'w');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  async copyFile(source: string, destination: string): Promise<void> {
    await copyFile(source, destination);
  },
  async copyFileIfAbsent(source: string, destination: string): Promise<boolean> {
    try {
      await copyFile(source, destination, fsConstants.COPYFILE_EXCL);
      return true;
    } catch (error) {
      if (errorCode(error) === 'EEXIST') return false;
      throw error;
    }
  },
  async rename(source: string, destination: string): Promise<void> {
    await rename(source, destination);
  },
  async removeIfExists(filePath: string): Promise<void> {
    await rm(filePath, { force: true });
  },
  async ensureDir(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true });
  },
});
