# @shinuan/adoption-flow

SHINUAN-VS-CORE-01（Issue #123）：Adoption→Home 共用**流程狀態層**與**可重現核心資料夾具（FIXTURE-CORE）**。

目的：讓 #124 的畫面只負責「顯示」與「點擊」，不重寫任何遺傳、胎數或領養規則。
本套件不含任何自製基因、胎數或遺傳公式；一切遺傳資料來自 `game-core` 的輸出（以夾具原樣承載）。

- 規格依據：Master PRD v2.1.31 §8.A（遺傳與領養）、§5.1（Game Core 純淨度）。
- 範圍：只做領養流程（F-2 只開放一對加菲；F-5 缺美術部位暫代並標示，不過濾、不重抽；U-7 維持現有父母清單）。
- 純淨度：`src/`（不含 `src/node/`）比照 Game Core——純 TypeScript，不使用 DOM、`fs`、`Date.now()`、`Math.random()`、React／React Native，由測試掃描把關。
- 只存在記憶體：不寫存檔、不寫 SQLite、不動帳號額度；**不模擬**每日免費額度與「待領養一胎」限制（E3）。

## 匯入方式

```ts
import { createFixtureDataSource, createInitialFlowState, dispatchFlowAction } from '@shinuan/adoption-flow';
// 夾具產生器（需讀檔，僅 Node）：
import { regenerateFixtureCoreText } from '@shinuan/adoption-flow/node';
```

## 流程狀態圖

```text
 SELECT_PARENTS ──SELECT_PARENTS──▶ CONFIRM_PAIRING ──CONFIRM_PAIRING──▶ LITTER_RESULT
   (選父母)  ◀────────BACK─────────  (確認配對／機率預覽) ◀──────BACK─────  (一胎結果)
                                                                     │  ▲
                                                           VIEW_KITTEN│  │BACK
                                                                     ▼  │
 ADOPTED ◀────CONFIRM_NAME────── NAMING ◀────CHOOSE_KITTEN──── VIEW_KITTEN
 (已領養，Home 只播 idle)         (命名) ───────BACK──────────▶ (查看單隻小貓；可再 VIEW_KITTEN 改看他隻)
   │
   └──RESET──▶ SELECT_PARENTS
```

| 狀態 | 合法動作 |
| --- | --- |
| `SELECT_PARENTS` | `SELECT_PARENTS` |
| `CONFIRM_PAIRING` | `CONFIRM_PAIRING`（可帶 `litterSeed`，預設取該配對第一筆）、`BACK` |
| `LITTER_RESULT` | `VIEW_KITTEN`、`BACK` |
| `VIEW_KITTEN` | `CHOOSE_KITTEN`、`VIEW_KITTEN`、`BACK` |
| `NAMING` | `CONFIRM_NAME`、`BACK` |
| `ADOPTED` | `RESET` |

- `dispatchFlowAction(source, state, action)` 為純函式，回傳 `{ ok: true, state }` 或 `{ ok: false, error, state }`；**永不丟出例外**，失敗時 `state` 與輸入相同。
- 錯誤碼：`INVALID_ACTION`、`ILLEGAL_TRANSITION`、`NO_PARENTS_AVAILABLE`、`PARENT_PAIR_NOT_FOUND`、`NO_LITTER_AVAILABLE`、`LITTER_SEED_NOT_FOUND`、`KITTEN_NOT_FOUND`、`INVALID_NAME`、`DATA_SOURCE_ERROR`。
- 命名長度沿用 `game-core` 的 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH`（1～12，以 Unicode 碼點計，與 `game-core` 一致）；含 ZWJ 的組合 emoji 會佔多個碼點。
- 空狀態：資料來源沒有資料時，`getSelectableParentPairs()` 回傳空陣列，`SELECT_PARENTS` 回 `NO_PARENTS_AVAILABLE`。

## 資料來源標示（`dataSource`）

流程層一律透過 `AdoptionDataSource` 介面取得資料，且每筆輸出（父母配對、配對預覽、一胎、單隻小貓、流程狀態）都帶 `dataSource`。

| 標示 | 說明 | 狀態 |
| --- | --- | --- |
| `FIXTURE-CORE` | 由 `game-core` 以固定 seed 產生、提交於 `fixtures/fixture-core.v1.json` 的資料 | 第一版實作 |
| `FIXTURE-STATIC` | 手寫靜態示意資料；目前僅保留標示（夾具檔可載入此標示） | 僅保留標示 |
| `CORE-SIM` | 執行期直接呼叫 `game-core` 即時產生 | **只留型別（`ReservedDataSourceTag`）與本說明，不實作、不啟用** |

### FIXTURE-CORE 與未來 CORE-SIM 的差異

| 項目 | FIXTURE-CORE（本版） | CORE-SIM（未來，未實作） |
| --- | --- | --- |
| 資料何時產生 | 開發時由 `pnpm fixture:core` 離線產生並提交 | 執行期每次呼叫 `game-core` |
| 可重現性 | 固定 20 組 seed（`vs-core-001`～`vs-core-020`），逐位元可重現 | 取決於呼叫時給的 seed 與設定 |
| 涵蓋範圍 | 只含 F-2 一對加菲；20 胎 | 由 `game-core` 與設定決定 |
| 與規則的關係 | 規則改變時測試失敗，須人工更新夾具並交 PO 核准 | 直接反映最新規則 |
| 暫代警告（F-5） | 夾具內記錄 `cat-compositor` 當時的警告 | 執行期即時取得 |
| 每日額度、帳號名額 | 不模擬 | 另行決定（不在 #123 範圍） |

## 夾具內容（`fixtures/fixture-core.v1.json`）

- 20 組 seed，每組記錄：① 配對機率預覽（`calculatePairingPreviewProbability`）；② `game-core` 輸出的完整一胎（`AdoptionLitter`）；③ 每隻小貓的 `cat-compositor` 暫代警告（`variant_fallback` 等，含要求值與實際值）。
- 中繼資料：PRNG 版本（`mulberry32-v1`）、產生工具版本、`content/genetics/*.json` 的 SHA-256。
- 輸出為固定排序 JSON（鍵排序、2 空格縮排、LF、結尾單一換行）；不過濾、不重抽 seed。
- 載入時由 `parseFixtureCore()` 驗證父母 ID、胎數 3～5、每隻小貓外觀欄位、暫代警告與中繼資料；任一項不符回報明確錯誤路徑。

## 如何重新產生與更新測試資料

```bash
pnpm fixture:core     # 重新產生 packages/adoption-flow/fixtures/fixture-core.v1.json
pnpm test             # 確認過期偵測與對照測試通過
```

過期偵測：測試會即時重新產生並與已提交檔案**逐位元比對**。一旦 `game-core`、`content/genetics/*.json` 或 `cat-compositor` 母片資產改變導致結果不同，測試失敗並提示
「測試資料已過期，執行 `pnpm fixture:core` 更新」。

更新規範（E5）：

1. 先確認差異是預期的（遺傳設定或規則變更已經過 PO 核准，或新增美術部位使暫代警告改變）。
2. 執行 `pnpm fixture:core` 並提交更新後的 JSON。
3. 在 PR 說明差異（哪些 seed、哪些欄位改變、原因），交 PO 核准；不得為了讓測試通過而過濾或重抽 seed。

注意：夾具以 LF 產生並提交；過期偵測會先把已提交檔案的 CRLF 正規化為 LF 再逐字元比對，因此 `core.autocrlf=true` 的 Windows 檢出不會誤判（內容真的不同仍判定過期）。

## 測試

- `test/flow.test.ts`：流程合法／非法轉移、命名長度邊界（0、1、12、13 字與 emoji）、資料來源標示、空狀態。
- `test/schema.test.ts`：Schema 驗證錯誤、固定排序 JSON。
- `test/fixture-core.test.ts`：夾具內容、逐位元重現、過期偵測負向測試（注入修改後的設定）、核心純淨度掃描。
- `tests/integration/fixture-core-vs-sandbox.test.ts`：同行程呼叫 local-sandbox 既有 API，用相同 seed 逐胎比對。
  設定環境變數 `VS_CORE_WRITE_TABLE=<檔案路徑>` 可另輸出對照表。
