import type { HybridObject } from 'react-native-nitro-modules';

/** 寫檔目標：slot → cacheDir/rive-slots/；card → cacheDir/card-snapshots/（ADR-005 §3.1） */
export type CodecFileTarget = 'slot' | 'card';

/** 解碼結果。data 為「借用」的原生環形緩衝區，生命週期見 ADR-005 §4。 */
export interface DecodedRgba {
  width: number;
  height: number;
  /** byteLength === width*height*4；RGBA、不預乘 alpha */
  data: ArrayBuffer;
  /** 原生端遞增序號（第幾次解碼呼叫，從 0 起算）；ring 位置 = seq % R */
  seq: number;
}

/** 鼻頭／肉球色（對應 Kotlin FeatureColor）。 */
export interface ComposeFeatureColor {
  id: string;
  hex: string;
  secondaryHex?: string;
}

/** 輕量外觀輸入（對應 CatAppearance／PetAppearance 與 §1.1 選配欄位；SHINUAN-PERF-01）。 */
export interface ComposeAppearance {
  head: string;
  ears: string;
  eyes: string;
  body: string;
  tail: string;
  coatPattern: string;
  pupilColor: string;
  primaryHex: string;
  secondaryHex?: string;
  /** 與 TS `colorParams` 對齊之選填欄位（預設 0）；合成器不再次疊加（契約 §1.1，TS `compositor.ts` 同樣忽略）。 */
  lightnessDelta?: number;
  saturationDelta?: number;
  coatLength?: string;
  noseColor?: ComposeFeatureColor;
  pawPadColor?: ComposeFeatureColor;
  /**
   * 體型等級；只有 1、2 有效果，省略與其他數值視為 0（輸出不變）。
   * 等級 1、2 時部分槽位的圖檔會比 1024 大（四邊等量加寬）。原生只依 cacheKey 命名檔案，呼叫端須把等級放進 cacheKey。
   */
  bodyLevel?: number;
}

/** composeCard 結果；cacheKey 原樣回傳（原生視為不透明字串）。 */
export interface ComposeCardResult {
  cacheKey: string;
  /** `file://` 絕對路徑（cacheDir/card-snapshots/，原子寫入） */
  uri: string;
  /** 合成警告碼訊息（`code:field`） */
  warnings: string[];
}

/** 側面圖載入設定（契約 §3.1.2）。整組素材是否齊全由 JS 先檢查，原生端只處理清單內的檔案。 */
export interface ComposeSideOptions {
  /** 只有 `true` 才輸出側面槽；`false` 時不得解碼任何側面檔。 */
  enabled: boolean;
  /** 側面槽輸出邊長（512 或 1024），與正面槽無關。 */
  resolution: number;
  /** 這隻貓會用到的側面檔名（含 `.png`），已解析別名、不重複。 */
  layerFiles: string[];
  /** 與 layerFiles 逐一對應、長度相同；格式同 configureComposeMasters 的 sources。 */
  sources: string[];
}

/** 一張側面槽圖檔。 */
export interface ComposeSideSlot {
  /** 槽位名稱（SIDE_SLOT_NAMES 之一） */
  slot: string;
  /** `file://` 絕對路徑（cacheDir/rive-slots/） */
  uri: string;
}

/** composeStageSlots 結果。 */
export interface ComposeStageResult {
  cacheKey: string;
  /**
   * 26 個（預設）或 36 個（已注入姿勢與理毛母片時）`file://` 路徑（cacheDir/rive-slots/），
   * 順序同 SLOT_NAMES，後接 slot_pose_sleep_curl／slot_pose_jump_leap／slot_pose_belly_roll／slot_pose_loaf／slot_pose_play／slot_pose_side_sleep／slot_pose_stretch（assetId 18..24）、slot_pose_groom_face／slot_pose_groom_chest／slot_pose_groom_leg（assetId 54..56），
   * 末端固定為 9 張嘴線與閉眼線（FACE_LINE_SLOT_NAMES 順序，assetId 45..53）。
   */
  slotUris: string[];
  /** 側面啟用時為 20 筆，依 SIDE_SLOT_NAMES 排序；未啟用時為空陣列。不併入 slotUris。 */
  sideSlots: ComposeSideSlot[];
  warnings: string[];
}

/**
 * 全部方法皆非同步（D2）；正式介面不得新增同步的 ArrayBuffer 方法。
 * 合成類方法被取消時 Promise 以 `Error("ERR_COMPOSE_CANCELLED: ...")` 拒絕（ADR-005 §3.2 格式），
 * JS 以訊息前綴辨識並靜默吞掉；其他錯誤碼 `ERR_COMPOSE_*`。
 */
export interface ShinuanPngCodec extends HybridObject<{ android: 'kotlin' }> {
  /** 以 APK 資源名讀原始 PNG 並解碼。 */
  decodeResource(resName: string): Promise<DecodedRgba>;
  /** 解碼 JS 提供的 PNG 位元組（debug 版 Metro http 資產）。 */
  decodeBytes(png: ArrayBuffer): Promise<DecodedRgba>;
  /** 放掉環形緩衝區的強參照。 */
  releaseDecodeBuffers(): Promise<void>;
  /** RGBA（不預乘）→ Bitmap.compress(PNG) → 寫入 target 目錄，回傳 `file://` 絕對路徑。 */
  encodePngToFile(
    rgba: ArrayBuffer,
    width: number,
    height: number,
    target: CodecFileTarget,
    fileName: string,
  ): Promise<string>;
  /** 清空 target 目錄。 */
  clearDir(target: CodecFileTarget): Promise<void>;
  /** 刪除 target 目錄內單一檔案；不存在視為成功。 */
  removeFile(target: CodecFileTarget, fileName: string): Promise<void>;
  /** 實機比對工具專用：讀回 App 自己寫出的 PNG 原始位元組。 */
  readOwnFile(target: CodecFileTarget, fileName: string): Promise<ArrayBuffer>;

  /**
   * 注入母片來源（原生層保存；重呼叫會重建母片池與 TintPlan 單例）。
   * layerFiles[i] 為母片檔名（含 `.png`），sources[i] 為其原生可讀來源：
   * APK 資源名（release）、`http(s)://`（Metro debug）或 `file://` 路徑。兩陣列長度須相同。
   */
  configureComposeMasters(layerFiles: string[], sources: string[]): Promise<void>;
  /** 背景合成 256×256 靜態卡片並原子寫入 card-snapshots/。 */
  composeCard(groupId: string, cacheKey: string, appearance: ComposeAppearance): Promise<ComposeCardResult>;
  /** 背景串流合成 1024×1024 的正面槽，連同 9 張嘴線與閉眼線原子寫入 rive-slots/；`side` 省略或 `enabled: false` 時只輸出正面。 */
  composeStageSlots(
    groupId: string,
    cacheKey: string,
    appearance: ComposeAppearance,
    side?: ComposeSideOptions,
  ): Promise<ComposeStageResult>;
  /** 取消 groupId：佇列中者立即以 ERR_COMPOSE_CANCELLED 拒絕，執行中者於母片層間中止。 */
  cancelGroup(groupId: string): Promise<void>;
  /** 預熱指定解析度（256 或 1024）之全部基準 TintPlan。 */
  prewarmCompose(resolution: number): Promise<void>;
}
