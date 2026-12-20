> **署名：** Dev 交付摘要｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-20 00:00（台北時間）

# SHINUAN-ART-03-REDRAW（#260）blocked-questions.md

狀態：**BLOCKED（動工前批判性審查，尚未寫任何程式、尚未派遣 developer）**
worktree：`D:\Temp\shinuan-art-03-redraw`，分支 `art/issue-260-pose-redraw-pawpad`

## Q1 【擋工】`slot_paw_pad_L/R` 的「特寫／舉掌才顯示」機制不存在（派工包 §6 停工條件 1）

**① 質疑點與依據**
- `packages/cat-rive-bridge/src/rive-pack.ts:77-78` 的 `closeup` 是 `PlacementSemantic`（`in_place | closeup | aligned`，L32），描述的是**素材擺放方式**，不是「何時顯示」的觸發條件。程式庫內我找不到任何「特寫／舉掌」狀態、ViewModel 屬性或動畫軌。
- `scene.rml` 中 paw_pad（`0:54`／`0:57`）在 `sleep`、`local_jump_air`、`local_belly_roll` 等動畫已為 0，在其餘約 7 個動畫（L3018、3175、3278、3472、3569、4607、4694、4878）為 1。
- 因此 D03 要求「一般姿勢一律隱藏、僅特寫／舉掌才顯示」，但**沒有任何「特寫／舉掌」狀態可供顯示**，隱藏後這兩個槽位在整個產品中將永遠不可見（死槽位）。若要保留「可顯示」能力，必須新增 `CatMainVM` 屬性或動畫軌，會破壞 `EXPECTED_VM_PROPERTIES` 12 屬性契約，這正是派工包明令須先停工的情況。
- 另外 `slot_paw_pad_*` 使用的是鎖死目錄 `assets/cats/exotic_flat_face/paw_pad__standard__base.png`（assets.rml L15-16），資產本身不可動。

**② 建議方案（請 PO 擇一）**
- **A（建議）：** 一般姿勢與靜態快照全部隱藏（scene.rml 各動畫 opacity 改 0、兩端 `snapshot-layout.ts` 與 `WidgetSnapshot.kt` 的 `REST_POSE_SLOTS` 移除 paw_pad）；保留 17/20 槽位、`DYNAMIC_SLOT_SPECS` 與 `closeup` 語意不變；**不新增**任何觸發機制，「舉掌顯示」留待後續獨立 Issue 立案。
- **B：** 同 A，另在本任務新增 ViewModel 屬性（例如 `pawPadVisible`）與動畫軌供特寫顯示。需 PO 核准修改 12 屬性契約與 PRD／契約文件。
- **C：** 僅在預設 idle／sit 隱藏，其餘動畫維持現狀（不符 D03「一律隱藏」文字）。

**③ 優缺點比較**
| 方案 | 優點 | 缺點 |
| --- | --- | --- |
| 原 Design（隱藏＋保留特寫顯示） | 符合 D03 字面 | 無觸發機制可實現，字面無法完成 |
| A | 範圍最小、不碰 VM 契約、直接解決肚子肉球 | paw_pad 暫時成為無出口的槽位，需另案 |
| B | 一次完整 | 動 12 屬性契約、需改契約文件與 drift 測試，範圍膨脹、風險高 |
| C | 改動最小 | 其他姿勢仍有肉球，與 D03 衝突 |

## Q2 【需確認】基準 SHA 不一致
- 派工包與 `po-decisions.md` 載明基準 `36facb77cbac47464a2a1ad0c2b01b4c8190c53f`；`prompt-claude-dev.md` 與目前 worktree 的 HEAD 為 `fb137888956c002e099f4a75f31e758de40e451e`（`master` 含 #293、#295）。
- 我未能核對兩者差異（Bash 複合 git 指令被權限擋下，尚未取得 `git log 36facb7..HEAD`）。
- **建議：** 以 `fb13788` 為準（prompt 與 worktree 一致），請 PO 確認；交付摘要將註記兩個 SHA。

## Q3 【建議確認】測試預期值與規格連動
- `tests/unit/cat-compositor.test.ts`（4 處）、`tests/integration/cat-compositor-assets.test.ts`（3 處）、`tests/unit/cat-rive-core.test.ts`（2 處）等引用 `slot_paw_pad`；Q1 方案 A 會移動這些測試的預期值。請確認這屬於可調整的「實作測試」而非 §2 保護的「驗收預期值（TC-01～TC-10、TC-MH-*）」。我判斷屬前者，但請 PO 確認。
- `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.1 亦記載 paw_pad 槽位；改動後契約文件需同步，但 `docs/specs/` 不在 R2 授權清單內。請確認是否授權更新該文件，或另案。

## 待 PO 回覆後復工
請至少裁決 Q1（A／B／C）與 Q2。Q3 若未回覆，我將採「僅改測試預期值、不改 docs/specs」並在交付摘要的 `## 待 PO 裁定` 揭露。

## R3 阻擋：pelvis.x hold 無自動復原（Dev 2026-12-20）
> **署名：** Dev 交付摘要｜Claude Code（developer 子代理）｜模型 claude-sonnet-5-5｜2026-12-20 （台北時間）

派工單 D10 要求在 `local_belly_roll`（0:644）為 `pelvis`（0:11）新增 `x` hold=75，並規定「若狀態機不會自動復原須停工」。

查核結果（`assets/rive/shinuan-cat-rml/scene.rml`）：
- 全檔沒有任何其他動畫對 `0:11` 鍵控 `x`（僅 `scaleX/scaleY/y/rotation` 等），`local_none`（0:639）為空動畫。
- 對照：`neck`（0:13）的 `x` 由 idle／walk／sit／sleep／eat／pet 等基底動畫鍵控，離開 belly_roll 後會被覆蓋回原值；`pelvis.x` 則無此機制。
- Rive 不會在動畫結束時自動還原未被其他動畫鍵控的屬性（AnimationState 的 `reset="true"` 僅重置動畫播放時間，不還原屬性值），故切離 belly_roll 後 `pelvis.x` 可能殘留 75，造成後續姿勢整體右移。

未修改任何檔案。可能選項（需 PO 裁定）：
A. 於基底動畫（idle／walk／sit／sleep／eat／pet）各補 `pelvis.x=0` hold（超出「只改 0:11/0:13 於 local_belly_roll」範圍，動到其他動畫）。
B. 於 `local_none` 與其他 local_* 補 `pelvis.x=0`。
C. 不用 pelvis.x，改以 `torso`/其他 belly_roll 專屬或已被鍵控的節點平移（需重做目視）。
D. PO 確認實機狀態機切換會重置，仍照 D10 實作（需實機驗證）。
