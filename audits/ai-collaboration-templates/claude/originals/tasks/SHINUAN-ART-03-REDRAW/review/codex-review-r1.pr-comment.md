## Codex CLI 外部 Code Review（R1）

- **判定（自動擷取）：** `CHANGES REQUESTED`
- **Reviewer：** Codex CLI 0.174.0，模型 指定 `gpt-6-luna`、實際 `gpt-6-luna`，唯讀沙盒 `unelevated`，不留存對話
- **報告署名行：** OK（Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-20 21:22）；本機路徑：0
- **審查時的 Repo HEAD：** `47c70a951984ec8a3ac16b77d5272384d34d7c79`
- **派工單：** `prompt-codex-review-r1.md`（任務資料夾 `review\`）
- **執行紀錄：** `codex-review-r1.log`（結束碼 0，耗時 143 秒）
- **上鏈方式：** 由 `run-codex-review.ps1` 在審查結束後自動原文張貼，不論判定為何一律張貼，內容未經人工修改。

---
> **署名：** Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-20 21:22（台北時間）

# PR #296 首輪 Code Review

**判定：CHANGES REQUESTED**

**範圍與狀態：** 依指定 Base `fb137888956c002e099f4a75f31e758de40e451e` 至 Head `47c70a951984ec8a3ac16b77d5272384d34d7c79` 審查。Repo `HEAD` 與指定 Head 相符，工作樹乾淨；Master PRD 前 3 行標題為 v2.1.33。整體範圍 `VERIFIED`。本次只做靜態唯讀檢查，未執行建置或測試，也未使用 `gh` 或網路指令。

## 審查重點與依據

1. **異動範圍與紅線：符合。** 42 個變更檔案涵蓋姿勢 PNG、姿勢與 Rive registry、Rive 場景及產物、Web／Android snapshot、compositor、授權測試與 Rive compositor contract §3.1。未見 `docs/PRD/`、`packages/game-core/`、`pnpm-lock.yaml`、`package.json`、鎖定資產目錄或預覽圖集的異動。`assets/registry/rive.registry.json` 隨 `.riv` 更新 SHA 與版本化檔名，屬維持註冊一致所需的最小同步。

2. **D07 方案 A：符合。** `scene.rml` 將 paw pad 兩槽設為預設透明，動畫 key 也把兩槽 opacity 設為 `0`；Web、Android `REST_POSE_SLOTS` 及 `WidgetSnapshot.kt` 移除 paw pad 繪製。兩端 TypeScript snapshot layout 的差異相同；17/20 槽、`DYNAMIC_SLOT_SPECS`、`closeup` 與 ViewModel 屬性未變更。參考 `assets/rive/shinuan-cat-rml/scene.rml:2610`、`apps/web-vertical-slice/src/view-model/snapshot-layout.ts:25`、`apps/android-vertical-slice/src/view-model/snapshot-layout.ts:28`、`apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/WidgetSnapshot.kt:16`。

3. **POSE_PAWS 雙端數值：符合。** TypeScript `POSE_PAWS` 與 Kotlin `posePaws` 中三種姿勢的數值一致，測試取樣點亦已同步。參考 `packages/cat-compositor/src/compositor.ts:838`、`apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/CatCompositorCore.kt:218`、`tests/unit/cat-compositor-pose-slots.test.ts:122`。

4. **姿勢 registry：變更方向合理，執行驗證未做。** 21 筆輸出雜湊與 redraw 原稿來源路徑已更新；`rawStage` 改為 `generated-raw`，缺少符合 schema 的逐資產加工證據時以 `processing.state: unknown` 記錄。15 筆 `approved` 降為 `processed`，符合待補核准依據的交付說明。`status.approved ?? 0` 可處理沒有 approved 計數欄位的情況；但本次未執行 `art:verify` 或測試，因此 registry 與驗證器的實際相容性為 `UNVERIFIED`。參考 `assets/registry/poses.registry.json:8`、`assets/registry/poses.registry.json:66`、`tests/unit/asset-registry-data.test.ts:86`。

5. **D08–D11 與動畫位置修正：靜態數值符合裁定。** `pose_adjust_jump_flip` 尾巴新增 `y=-28`；站姿 torso 與 chest ruff 均為 `y=-66`，snapshot 對應 `cy=624`。`local_belly_roll` 的 neck `0:13` 為 `x=-173`、`y=-215`、rotation `-0.632/-0.582/-0.632`；`pelvis` `0:11` 為 `x=75`。`idle`、`walk`、`sit`、`sleep`、`eat`、`pet` 各加入 `x=0` hold，與 D10、D11 文字一致。參考 `assets/rive/shinuan-cat-rml/scene.rml:2908`、`assets/rive/shinuan-cat-rml/scene.rml:4895`、`assets/rive/shinuan-cat-rml/scene.rml:4918`。

6. **交付摘要與 PO 裁定追蹤：部分完成狀態有如實標示。** D06 標為部分，並註明預覽已提供、PO 目視待確認；各輪測試方式亦有記錄，未把開發自測宣稱為獨立 QA。R3 摘要記載 belly roll Rive runtime 截圖未產出。此項仍留有驗收證據缺口，詳列於 Non-blocking。

## Blocking

無。

## Non-blocking

1. **D06 的 belly roll Rive 執行畫面證據尚缺。** R3 交付摘要表示 `rive-screenshots\` 沒有 belly roll runtime flow 畫面；派工要求檢視合成預覽與 Rive 畫面，而 PO 對 preview sheet 的目視確認不能替代 Rive 執行畫面的證據。請在獨立 QA 或後續交付中補上 belly roll Rive 截圖及方向／尺寸紀錄，再確認 D06 完成狀態。參考 `assets/rive/shinuan-cat-rml/scene.rml:4895`；外部交付證據位置為 Dropbox `tasks/SHINUAN-ART-03-REDRAW/dev/delivery-summary.md` 的「R3 目視驗收」段落。

## 審查限制

未執行 `corepack pnpm test`、`rive:verify`、`art:verify` 或其他建置／測試指令，因派工單限定唯讀審查。開發摘要中的自測結果僅作交付紀錄參考，不能作為獨立 QA 證據。本輪沒有額外展開派工定位表以外的規格段落；為追蹤 D10、D11，另讀取了 `po-decisions.md` 中對應裁定，以及交付摘要 R3 的 D 對照與目視驗收記錄。

REVIEW-RESULT: CHANGES REQUESTED
REVIEW-HEAD: 47c70a951984ec8a3ac16b77d5272384d34d7c79
REVIEW-BLOCKING: 0
REVIEW-NONBLOCKING: 1