/**
 * 執行期（CORE-SIM）資料來源組裝（#212 PR-3 段 A）。純函式，不含任何平台 API：
 * 設定 JSON 與可用圖層 key 一律由呼叫端注入（不得 import 資產 URL、`import.meta.glob`、`?url`）。
 */
import { createLiveDataSource, type LiveAdoptionDataSource, type LitterSeedProvider } from '@shinuan/adoption-flow';
import { predictCompositorWarnings } from '@shinuan/cat-compositor';
import { validateGameConfigWithPresetParents } from '@shinuan/config-loader/pure';

/** 五份 content JSON（由 `main.tsx` 以靜態 import 取得後傳入）。 */
export interface ContentJson {
  readonly breeds: unknown;
  readonly traits: unknown;
  readonly appearanceCompatibility: unknown;
  readonly foodCatalog: unknown;
  readonly presetParents: unknown;
}

/** 資產檔名（含 `.png`）→ 圖層 key 集合（去副檔名）；非圖層檔（如 ANCHOR 母片）去副檔名後無害。 */
export function layerKeysFromFileNames(fileNames: readonly string[]): ReadonlySet<string> {
  return new Set(fileNames.map((name) => name.replace(/\.png$/i, '')));
}

export type BuildLiveSourceResult =
  | { readonly ok: true; readonly source: LiveAdoptionDataSource }
  | { readonly ok: false; readonly message: string };

/** 驗證設定並建立 live 資料來源；設定驗證失敗回傳逐項錯誤訊息（App 顯示 fatal-error）。 */
export function buildLiveSource(
  content: ContentJson,
  availableLayerKeys: ReadonlySet<string>,
  seedProvider: LitterSeedProvider,
): BuildLiveSourceResult {
  const validated = validateGameConfigWithPresetParents(content);
  if (!validated.ok) {
    const lines = validated.errors.map((e) => `${e.file ?? ''} ${e.path ?? ''} ${e.code}: ${e.message}`.trim());
    return { ok: false, message: `遊戲設定驗證失敗：\n${lines.join('\n')}` };
  }
  const source = createLiveDataSource({
    config: validated.data,
    collectWarnings: (appearance) => predictCompositorWarnings(appearance, availableLayerKeys),
    seedProvider,
  });
  return { ok: true, source };
}
