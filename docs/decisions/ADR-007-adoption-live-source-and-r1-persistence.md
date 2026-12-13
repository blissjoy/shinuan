# ADR-007：領養資料來源改為執行期 Game Core，與 R1 本機持久化

- **狀態：** `ACCEPTED（文件 PR #223 已合併；實作 PR-1、PR-2 已合併，PR-3 為本 PR）`
- **決策日期：** 2026-12-12（PO 裁定）
- **任務：** `SHINUAN-ADOPT-LIVE-01`（Issue #212）
- **關聯規格：** [ADR-006](./ADR-006-phase-b-vertical-slice-delivery-strategy.md)；`docs/specs/SPEC-01-contracts-config-genetics/S1-04-preset-parents-litter-design.md` §3、§4、§6；[ADR-003](./ADR-003-save-storage-json-to-sqlite.md)；Master PRD v2.1.32
- **PO 裁定依據：** `SHINUAN-ADOPT-LIVE-01` `po-decisions.md` D1～D13（下稱「ADOPT-LIVE-01」）；承接 `SHINUAN-CATROOM-01` `po-decisions.md` D1-Q1、D2-Q3、D4（下稱「CATROOM-01」）；設計草案 r1 第 13 節待裁定題 Q 編號（以 ADOPT-LIVE-01 D4 裁定為準）
- **性質：** 本 ADR 只記錄已由 PO 裁決的事實，不新增任何決策。

---

## 1. 背景

垂直切片（ADR-006）原先的領養資料來源是黃金夾具（`FIXTURE-CORE`），只開放一對加菲父母（ADR-006 F-2、U-7），且 `SHINUAN-VS-CORE-01` 規定不模擬每日額度（E3）、不啟用 `CORE-SIM` 標示（E7）。

PO 在 CATROOM-01 裁定現在就納入全部預設父母（目前 42 隻，含跨品種配對；D2-Q3），且預設父母顯示色取自基因型（D1-Q1）。Issue #212 作為候選貓房（#201）的前置，將領養資料來源改為執行期呼叫 Game Core。ADOPT-LIVE-01 D1 進一步裁定：每日 3 胎上限必須保存在玩家手機裡，關掉 App 不得重算（對齊 S1-04 §4、TC-10「重啟保留計數不重算」）；因手動測試需要大量生產，必須同時提供測試用的不限次數方式（D1）。

## 2. 已裁決事項

以下每條標註來源（ADOPT-LIVE-01 或 CATROOM-01 條號；Q 編號為設計草案第 13 節題號，PO 於 ADOPT-LIVE-01 D4 全部照草案建議，Q21 改採 B）。

### 2.1 分層與介面（D4 Q1、Q2、Q4）

1. **分層：** App 層（Web／Android）負責靜態內容 import、時鐘取樣、儲存實作、seed 提供、暫代警告收集與測試工具旗標，並注入 `@shinuan/adoption-flow` 核心（純 TypeScript，只依賴 contracts 與 game-core）；核心再呼叫 `@shinuan/game-core`。流程仍是同步純函式，時間樣本由 App 於派發動作前取得並放在動作參數中。
2. **資料來源層級（Q2 A）：** 執行期資料來源放在 `adoption-flow`；`createLiveDataSource` 回傳全部公 × 全部母共 432 組配對（18 公 × 24 母），預覽呼叫 `calculatePairingPreviewProbability`，一胎呼叫 `generateLitterFromParents`，`GeneticsError` 一律轉為 `DATA_SOURCE_ERROR`。
3. **啟用 `CORE-SIM`（Q1 A）：** 資料來源標示 `CORE-SIM` 啟用，推翻 VS-CORE-01 E7。
4. **帳號名額（Q4 A）：** 垂直切片不模擬帳號名額，領養成功只清除待領養胎，不呼叫 `confirmLitterAdoption`；`accountMeta` 與 `confirmLitterAdoption` 仍不在垂直切片模擬範圍。
5. **預設父母顯示色（CATROOM-01 D1-Q1）：** 取自 Game Core 既有 `resolveCoatPhenotype(coatGenotype)` 的主色與副色，不套用 ±8% 微調，不新增色碼表與父母資料欄位；規格補述見 S1-04 §3 末尾。
6. **父母範圍（CATROOM-01 D2-Q3）：** 全部預設父母皆可選，ADR-006 F-2、U-7 不再限制（見該 ADR 補註）；F-5 不變。

### 2.2 seed、暫代警告、夾具、設定載入（D4 Q7、Q13、Q14、Q15）

7. **seed（Q7 S-A）：** 由 App 層 `LitterSeedProvider` 以時鐘加流水號產生，長度上限 64。
8. **暫代警告（Q13 W-A）：** `cat-compositor` 新增純函式 `predictCompositorWarnings`，與合成共用變體與遮罩判定，App 以母片檔名清單建立可用圖層集合；F-5「不過濾、不重抽」照常遵守。
9. **夾具（Q14 F-A）：** 保留黃金夾具作為測試樣本，App 不打包；以等價測試對照執行期結果。
10. **設定載入（Q15 C-1）：** 新增 `@shinuan/config-loader/pure` 子路徑，提供不含 Node 模組的純驗證與組裝函式，供 App 打包使用。

### 2.3 R1 持久化分層與紀錄格式 v1（ADOPT-LIVE-01 D1、D2、D4；設計草案 §5.2、§5.3）

11. **R1 要做且要持久（D1、D2）：** 手機保存次數與最後育種時間、重啟不重算；本地日曆日換日；時鐘回撥拒絕重置；未領養的那一胎持久保存。此裁定推翻 VS-CORE-01 E3。
12. **狀態位置：**

    | 項目 | 位置 |
    | --- | --- |
    | R1 規則判定 | Game Core `requestDailyLitter`、`getDailyLitterStatus`、`syncDailyLimitsForDate`（既有，不改） |
    | 執行中的 R1 狀態 | `adoption-flow` 的 `FlowState.session` |
    | R1 紀錄格式與驗證 | `adoption-flow` `session.ts`（純函式） |
    | 實際讀寫 | App 注入 `AdoptionSessionStore`（Android：`@react-native-async-storage/async-storage`；Web：`window.localStorage`） |

13. **紀錄格式 v1：** 單一 key `shinuan.vslice.adoptionSession.v1`，值為固定排序 JSON，欄位為 `schemaVersion`（1）、`dailyLimits`（Game Core 契約原樣）、`activePendingLitter`（未領養那一胎，完整保存）、`clockAnchor`（`{ bootId, elapsedMs, wallMs }` 或 `null`），以及依 D4 Q21 改採 B 新增的 `testMode` 欄位（測試無上限開關狀態，跨重啟保存，只限開發測試版）。寫入單一 key 為整筆取代，一胎、計數、錨點於同一次寫入中一起生效。
14. **先存檔、再生效：** 新狀態先 `await store.save(...)`，成功才交給畫面；失敗則丟棄新狀態並顯示儲存失敗（`SESSION_PERSIST_FAILED`），符合 S1-04 §4 第 3 點的原子寫入。
15. **不改正式存檔：** 不改 `contracts` 的 `DailyLimits`／`GameState`，不動正式存檔格式（[ADR-003](./ADR-003-save-storage-json-to-sqlite.md)）；`clockAnchor` 併入正式存檔留待後續另案。
16. **紀錄損壞（Q17 A）：** 開發測試版顯示錯誤並提供「清除育種紀錄」；非開發測試版視為新玩家並於診斷紀錄記一筆。
17. **啟動呈現（Q19 A）：** 有未領養胎時，入口顯示「繼續上次那一胎」。
18. **測試工具（D2 ①-5～①-8、D4 Q21 B）：** 診斷面板提供「測試無上限開關」（預設關閉；開關狀態可跨重啟保存，但僅限開發測試建置；開啟時不扣次數、不執行時鐘檢查，所有畫面常駐「測試模式：不限胎數」）與「清除育種紀錄」按鈕；開關只在開發測試版出現。
19. **R1 在 adoption-flow 為選用模式（D11，Manager 實作細節判斷，非 PO 裁定、PO 可推翻）：** 未啟用時流程行為與 master 完全相同，讓現有 App 在 PR-3 接線前不受影響。

### 2.4 時間調快偵測（ADOPT-LIVE-01 D3；D4 Q16、Q18、Q20）

20. **方案 A（D3）：** 沿用時鐘回撥拒絕重置；新增「同一次開機期間，手機時間前進量明顯大於開機後經過時間（單調時鐘）即判定調快並拒絕」。方案 B（檢查自動設定時間）不採用；方案 C（伺服器時間）留待日後有伺服器時。
21. **層級（Q16 A）：** Game Core 純新增 `assessClockForwardJump` 與門檻常數 `CLOCK_FORWARD_JUMP_THRESHOLD_MS`，既有函式不動。
22. **門檻（Q20）：** 1 小時（`3,600,000` ms）。
23. **Android：** 以自寫 Kotlin 模組 `ShinuanClockModule` 取得 `elapsedRealtime`（含睡眠）與開機識別，不引入第三方套件。
24. **Web（Q18 A）：** 不偵測調快，只套用既有回撥規則，並於說明文件註明。
25. **規格補述：** S1-04 §4 第 2-1 點與 §6 第 2 點 TC-10 的 R1 驗收句（D3 ③）。

### 2.5 開發測試版判定（ADOPT-LIVE-01 D2 ①-8；設計草案 §5.8）

26. **Android：** `app/build.gradle` 各 buildType 的 `buildConfigField "boolean", "SHINUAN_TEST_TOOLS"`：`debug`、`measure` 為 true，`release` 為 false，由 `ShinuanClockModule` 傳給 JS。
27. **Web：** 建置期常數 `import.meta.env.DEV || import.meta.env.VITE_SHINUAN_TEST_TOOLS === '1'`。
28. **雙重防護：** 旗標為 false 時診斷面板不渲染測試工具，流程層亦拒絕對應動作。

### 2.6 取代範圍

- 取代 `SHINUAN-VS-CORE-01` **E3**（不模擬每日額度），依 ADOPT-LIVE-01 D1、D2。
- 取代 `SHINUAN-VS-CORE-01` **E7**（不啟用 `CORE-SIM`），依 CATROOM-01 D2-Q3 與 ADOPT-LIVE-01 D4 Q1。
- 純淨度測試禁用字清單移除 R1 相關字詞，由 D5 授權。

### 2.7 實作狀態（截至 2026-12-13，照實記錄）

- **PR-1（#216，執行期資料來源）：** 已合併（`8bada23`，ADOPT-LIVE-01 D9）。
- **文件 PR（#223，本 ADR 與 SPEC-MAP 補註）：** 已合併（`94146cc`，D15）。
- **PR-2（#222，R1 每日 3 胎／手機存檔／調快偵測／測試工具）：** 已合併（`cc9a7fc`，D16）。
- **PR-3（App 接線、async-storage、`ShinuanClockModule`）：** 本 PR（#212 PR-3）；依 D26 免做獨立 QA，尚待 Code Review 與 PO 合併。
- 依賴 `@react-native-async-storage/async-storage` 已獲授權安裝（D2 ②）；版本與 RN 0.88.1 的相容性 UNVERIFIED，開發時建置驗證，需改 Gradle 設定即停工（D4）。

## 3. 捨棄的方案與理由（僅列已記錄者）

- **R-A「只存在記憶體、重啟 App 就歸零」：** 由 D1 退回；每日 3 胎上限必須保存在手機。
- **時間調快偵測方案 B（檢查自動設定時間）：** D3 不採用。
- **時間調快偵測方案 C（伺服器時間）：** D3 留待日後有伺服器時。
- **Web 端調快偵測（Q18 B）、測試開關不保存（Q21 A）：** D4 分別採 A 與改採 B。

## 4. 後果與後續

1. 新增依賴 `@react-native-async-storage/async-storage`（D2 ② 授權，須鎖定於 `pnpm-lock.yaml`）。
2. 新增 App 自寫原生模組 `ShinuanClockModule`。
3. 新增套件匯出 `@shinuan/config-loader/pure`、`cat-compositor.predictCompositorWarnings`、Game Core `assessClockForwardJump`。
4. 垂直切片 R1 紀錄格式 v1 與正式存檔的併入留待後續。

### 已知限制

- **L-1** 重開機後無法比對（D3 已接受）；之後調回正確時間會被既有回撥規則鎖住，直到真實時間追上。
- **L-2** Web 不偵測調快（Q18 A）。
- **L-3** 解除安裝 App、清除 App 資料或清除瀏覽器網站資料，會清空育種紀錄；方案 C 伺服器時間留待日後。
- **L-4** Root 或其他修改儲存內容的手段不在防護範圍內。
