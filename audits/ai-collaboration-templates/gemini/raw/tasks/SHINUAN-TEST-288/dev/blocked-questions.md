> **署名：** Dev 交付摘要｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-18 21:25（台北時間）

# SHINUAN-TEST-288 blocked-questions（D04 接續輪）

## 狀態
D04 的 7 筆 typecheck 錯誤已修正，`corepack pnpm typecheck` 全綠；但全量 `corepack pnpm test` 另有**超出 D04 清單的基準既有失敗**，依紅線第 4 點停工，尚未 commit／push／建 PR。

## 批判性審查（動手前）
- 方案 B 無疑義：`jsx: "react-jsx"` 加入 `tests/tsconfig.json` 後，tsc 未產生新錯誤（未排除任何 `include`）。`apps/android-vertical-slice/tsconfig.json` 繼承 RN 設定，未衝突。
- 已做的異動（皆在 D04 授權內）：
  1. `tests/tsconfig.json`：加 `"jsx": "react-jsx"`（解 TS6142）。`home-actions.test.ts` 不需改動。
  2. `apps/android-vertical-slice/test/stage-controller.test.ts`：以本地 `deferred()` helper 取代 4 處 `Promise.withResolvers`（解 TS2550×4）。
  3. `tests/unit/asset-registry-data.test.ts`：刪未使用之 `formalPngCount`（TS6133）；`collection!.assets`（TS18048）。
- 受影響 3 檔單獨跑：3 files／47 tests 全過。`tsc -p tests --noEmit` 退出碼 0。

## ① 質疑點與依據：全量 `corepack pnpm test` 有 3 項失敗（3 failed／3703 passed／1 skipped）
| 測試 | 現象 | 與本輪異動關係 |
| --- | --- | --- |
| `apps/web-vertical-slice/test/source-guard.test.ts` U-9「src 內無寫死色碼與長度」 | `styles/app.css:1555、1595、1618…` 有寫死長度／rgb | 未改任何 `src/`／CSS；為基準既有（單獨重跑仍失敗，可重現） |
| `tests/unit/cat-rive-bridge.test.ts` AC-1「純核心入口零 Node／DOM 依賴」 | 相依模組清單多出 1 項（預期 3 項，實得 4 項） | 未改 `packages/cat-rive-bridge`；單獨重跑仍失敗，可重現 |
| `tests/unit/art-lifecycle-release-gate.test.ts` DEV-4 | 全量時 69,939ms 逾時 | 單獨重跑通過（PIT-023 類負載逾時，非確定性） |

前兩項屬正式 `src/` 或測試預期與現況不符，修正需動 `src/` 或改斷言，皆超出 D01／D04 授權（紅線禁改 `src/`、不得放寬斷言）。我無法在不使用 `git stash`／`git checkout` 的條件下對基準 SHA 重跑確認，但這些測試所涉檔案本輪皆零異動，判斷為基準既有。

## ② 建議方案
- 方案 1（推薦）：另開 Issue 處理 source-guard 與 cat-rive-bridge 兩項；#288 照現況（2 測試檔＋D04 4 檔）建 PR，PR 內明載此 2 項為基準既有失敗，由 PO 裁定是否容許 Merge。art-lifecycle 逾時單獨重跑附證。
- 方案 2：再擴大 D 授權，納入修正這 2 項（可能要改 `apps/web-vertical-slice/src` 的 CSS 或 `packages/cat-rive-bridge` 的依賴／斷言）。
- 方案 3：先請 Gemini 在乾淨基準 worktree 確認這 2 項在 `b570e0b` 確實失敗，再決定 1 或 2。

## ③ 優缺點
| 選項 | 優點 | 缺點 |
| --- | --- | --- |
| 1 | 範圍不膨脹，#288 維持純測試檔 | PR 全量測試非全綠，Merge 門檻需 PO 例外 |
| 2 | 全綠 | 觸及 `src/` 與斷言，風險與審查成本高，範圍偏離 #288 |
| 3 | 事實先確認，避免誤判 | 多一輪等待 |

## 現況
工作目錄 `D:\Temp\shinuan-288`，5 檔未 commit（D01 2 檔＋D04 3 檔），HEAD `b570e0bbde91ca4b62c7520673d1900350a2ca98`。未執行 `node scripts/check-shinuan-integrity.mjs` 與 `git diff --check`（待 PO 裁決後補跑）。
