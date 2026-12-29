# web-vertical-slice — 瀏覽器垂直切片（SHINUAN-VS-WEB-01，Issue #124）

在瀏覽器完整走一次「入口 → 選父母 → 配對預覽 → 生一胎 → 看小貓（真實 Rive）→ 命名領養 → Home（養成流程與手機共用）→ 重置」。

> 規格依據：Master PRD v2.1.32；`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3（1024×1024 正式注入解析度）；`docs/decisions/ADR-004-rive-data-binding-migration.md`；
> `docs/decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md`（UI 規範 U-8～U-11）；`docs/decisions/ADR-007-adoption-live-source-and-r1-persistence.md`（R1 與已知限制）；PO 決策 D2 見 Issue #124。
> 本頁與自動化屬開發自測，**不等於獨立 QA 驗收**。

## 1. 架構與邊界

| 項目 | 作法 |
| --- | --- |
| UI 框架 | React DOM 19.3.0＋Vite 8.3.8（不使用 `@vitejs/plugin-react`；Vite 內建轉譯 `.tsx`，沒有 Fast Refresh，改元件會整頁重新載入） |
| 流程狀態 | 流程動作透過 `@shinuan/adoption-flow` 之 `dispatchFlowAction`（重置在非 Home 步驟改用 `createInitialFlowState`，並保留育種紀錄，見 `src/view-model/flow.ts` `resetFlow`）；資料來源 `CORE-SIM`（執行期由 `content/` 設定經 `@shinuan/config-loader/pure` 驗證後以 `createLiveDataSource` 產生；App 不載入 FIXTURE-CORE，夾具只在 `test/`、`e2e/` 使用）。育種紀錄（R1）以 `src/platform/session-store.ts` 存於 localStorage（鍵 `shinuan.vslice.adoptionSession.v1`），先存檔再生效。UI 不計算遺傳；重抽也是送出流程動作（`REDRAW`），由資料來源產生新的一胎 |
| 檢視層 | `src/view-model/`：純 TypeScript（不依賴 React／DOM），畫面文字、標籤對照、F-5 標示、機率條、seed 清單、卡片版面、UI token 存取 |
| 合成 | `src/compositing/`：瀏覽器內合成（比照 rive-web-spike 模式 B，於本 App 重新實作，不 import `apps/*`）。合成輸入只用小貓之 `genetics.appearance`；注入解析度 1024×1024 |
| Rive | `src/rive-stage/`：全 App 唯一 import `@shinuan/cat-rive-web`、`@rive-app/webgl2` 的地方（Q3 規則①）。控制方式為 ViewModel Data Binding（ADR-004 第 2a 單）；動作與姿勢只在 `stage-controller.ts` 寫入，`RiveStage` 以 ref 提供與手機相同的操作（`HomeStageHandle`），不自行決定動作與時間。全站只有 1 個 `RiveStage` 元件（單隻小貓頁與 Home 共用），同一時間最多 1 個 Rive 實例；換頁或換貓時先釋放（dispose）再建立 |
| 養成流程（#338） | 與手機共用 `@shinuan/pet-session`：已領養存檔（鍵 `shinuan.vslice.adoptedCat.v1`，v2 內含 GameState）、互動結算、離開期間補算、前景定時推進、首頁互動與沒互動時的動作。本 App 只提供 `src/platform/` 的 localStorage、頁面可見狀態（隱藏＝背景）、時鐘與舞台；不得自行寫入已領養存檔（`test/source-guard.test.ts` 守門） |
| 一胎卡片 | `composeStaticWidgetSnapshot` 靜態圖（不建立 Rive 實例）。版面自 `assets/rive/shinuan-cat-rml/scene.rml` rest pose 推導，**只供本 App 顯示、不是規格值**；不含 `.riv` 內建之眼皮、嘴、鬍鬚線稿與眼睛裁切，與 Rive 舞台畫面不會逐像素相同 |
| UI token | `content/ui/ui-tokens.v1.json` 為唯一數值正本；`src/view-model/ui-tokens.ts` 把 token 轉成 CSS 變數與「文字＋底色」配對 class（`.pair-*`），元件只引用 token／配對名稱，不寫死色碼與尺寸 |
| 字型 | `assets/fonts/jf-openhuninn-2.1/`（官方原檔＋LICENSE 全文＋`SOURCE.md`），`src/styles/fonts.css` 以 `@font-face`（`font-display: swap`）載入；字型只有 Regular 一種字重，粗體由瀏覽器自動合成 |
| 版面 | 電腦瀏覽器以置中手機寬度欄位呈現（基準 390×844）；Home 背景只用 `color.bg.paper` 純色 |

## 2. 啟動（PO 驗收用）

於 Repo 根目錄：

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm vs:web            # 啟動開發伺服器 http://127.0.0.1:5200/
```

用 Chrome／Edge 開啟 `http://127.0.0.1:5200/`。首次進入單隻小貓頁時，Rive Runtime 會先播放約 2 秒的黑底「RIVE」標誌動畫，之後才出現貓咪（Runtime 行為）。

## 3. PO 驗收操作步驟

1. **入口**：看到「拾暖伴伴」與「資料來源：CORE-SIM」徽章，並顯示「今日剩餘 n／3 胎」（測試模式開啟時改為「今日胎數：不限（測試模式）」；R1，見第 5 節）；頁面底部「🔧 診斷面板」可點開／收合。按「商店」「設定」可進入佔位頁，左上 ← 返回。
2. **選父母（F-2）**：按「開始領養 🐾」。預設父母全部可點選（資料來源為 live，鎖定數 0；`e2e/main-flow.spec.ts` 驗證可選數等於 `preset-parents.v1.json` 全部筆數）；父母卡片不顯示隱性特徵標籤。兩位都選好後按「看看寶寶會長怎樣」。
3. **配對預覽**：機率條與百分比；父母同色系時為兩段「像爸媽色／驚喜新色」，否則為三段「像爸爸色／像媽媽色／驚喜新色」，原樣轉述資料來源（E2E 於指定 `vs-core-001` 時與夾具逐項比對，見 `e2e/main-flow.spec.ts`）。
4. **（可選）指定 seed（E5）**：在診斷面板的「一胎 seed」下拉選 `vs-core-001`～`vs-core-020`（預設＝自動 live seed，格式 `live-<時間>-<序號>`、長度 ≤ 64）。下拉只在「選父母」「配對預覽」步驟可用，出生後鎖定；選了 seed 只是記住，不會立即重建；有待領養胎時直導育兒房，中控台不會同時存在待領養胎，因此按「誕生」不再出放棄確認框。
5. **生一胎（F-5）**：按「誕生這一胎 🐾」。顯示「✨ 誕生了 N 隻小貓！」與 N 張卡片（N 由資料來源依該胎結果決定）。缺美術部位的小貓卡片顯示「🎨 部分部位美術製作中（實際：部位 要求值）」；只有資料來源標出暫代警告（`placeholderWarnings`）的小貓才會顯示（`src/view-model/kitten-card.ts`；目前夾具 20 組 seed 皆無暫代警告）。所有小貓都會顯示，不過濾、不重抽。
6. **看小貓**：點任一卡片 → 上方為真實 Rive 貓咪（只播 idle），下方為性別、花色・毛長、暫代標示與遺傳小知識；下方 1～N 圓鈕可切換同胎其他小貓。
7. **命名領養**：按「領養這隻 💕」→ 輸入名字（1～12 個字；只輸入空白會顯示錯誤）→「就叫這個名字 🏠」。
8. **Home**：顯示 Rive 貓咪與房間上方的狀態列（飽食、水分、心情、健康四條狀態條與積分）；點狀態列展開貓的名字、數值與連續照顧，再點收合。可摸頭、餵食、喝水、睡覺／醒來，也可直接點貓；結果由 Game Core 結算並存檔，重新整理後保留。沒有互動時的動作（坐、趴、玩耍、睡覺等）由 Game Core 決定；走路與追逐時貓會左右移動、碰到邊界轉向，也會跳上坐墊、窗台與跳台；互動時停在原地；系統開啟「減少動態效果」時維持正面走路（不側走、不奔跑、不跳上家具）；走路中開啟會先停住，下一次走路起正面走，關閉後恢復側走。
9. **重置**：貓家按狀態列右邊的齒輪 →「重置」→ 確認後回到入口（領養途中沒有重置）；重置不清除育種紀錄（今日胎數與待領養胎保留）。重走時於診斷面板指定同一個固定 seed（例如 `vs-core-001`）與同一對父母，在當日仍有剩餘胎數或已開啟測試模式時，會得到相同的一胎（`e2e/main-flow.spec.ts` 的「重現」段落；預設 live seed 每次不同）。若仍有同一對父母的待領養胎且未指定 seed，按「誕生」會接續該胎。
10. **診斷面板**：可看到資料來源、流程步驟、目前 seed、「Rive 控制方式：ViewModel Data Binding（ADR-004 第 2a 單）」、Runtime 版本、各槽注入狀態（正面 33 槽，含側面 53 槽）、ViewModel 契約、`coreAnimIndex`（讀取值）、Rive 實例建立／釋放數、資產池耗時、「暫代警告 vs 預測」是否一致、字型載入狀態。

錯誤畫面可用診斷參數重現（只供驗證，正常使用不帶參數）：`?vsFault=riv-missing`（.riv 404）、`riv-corrupt`（.riv 損毀）、`part-missing`（母片 404）、`compose`（合成失敗）。進入單隻小貓頁時舞台位置會顯示「舞台載入失敗（階段）」與原因，並釋放 Rive 實例與圖片資源。

## 4. 自動化

```bash
corepack pnpm --filter @shinuan/web-vertical-slice exec playwright install chromium   # 首次（下載瀏覽器至使用者快取目錄）
corepack pnpm vs:web:e2e                                                             # 全部 E2E（headless；含 production 專案，playwright 設定會先 vite build 再 preview）
corepack pnpm vitest run apps/web-vertical-slice/test tests/unit/ui-tokens-contrast.test.ts   # 含 test/r1-app.test.ts（時鐘樣本、live seed、createFlowDriver）
```

| E2E 檔案 | 內容 |
| --- | --- |
| `e2e/main-flow.spec.ts` | 完整流程、F-2、F-5（指定固定 seed 時與夾具逐張比對）、執行期暫代警告＝夾具、53 槽 loaded、ViewModel 契約、預設 idle、換貓時舊實例釋放、命名錯誤、Home idle、重置與重現、console 規則 |
| `e2e/ac2-stage-pixels.spec.ts` | 舞台非透明像素比例（截圖量測）＋ 53 槽／契約 |
| `e2e/room-interactions.spec.ts` | 首頁觸摸、餵食、喝水、睡覺的動作、圖示、碗與夜間背景；視線跟隨滑鼠 |
| `e2e/pet-care.spec.ts` | 重新整理不洗進度、兩個分頁同步與清除、健康危急、深夜自己睡著、較新版本存檔鎖定 |
| `e2e/ac3-font.spec.ts` | 字型 HTTP 200、FontFace loaded、計算後字型堆疊、全部畫面漢字由 jf-openhuninn 涵蓋 |
| `e2e/errors.spec.ts` | 4 種故障注入之錯誤畫面與資源釋放 |
| `e2e/seed-and-nav.spec.ts` | seed 下拉（指定固定 seed 與夾具一致、預設為 live seed）、佔位頁、返回鍵、Home 進出佔位頁後舞台重建 |
| `e2e/r1.spec.ts` | R1：剩餘胎數、重新載入後直導育兒房（同一胎、不扣次數）、重抽與離開育兒房確認、每日上限、連點誕生只扣一胎、兄弟姊妹提示、測試模式與清除育種紀錄、損壞紀錄（開發版） |
| `e2e/test-tools-prod.spec.ts` | 正式建置（`vite build` ＋ `vite preview`，playwright 專案 `production`，埠 5201）：不渲染測試工具與橫幅、預寫入 `testMode:true` 仍受每日上限、損壞紀錄視為新玩家 |

**Console 規則（PO D2 Q3 規則③）**：E2E 收集全部 console warning／error、pageerror 與 HTTP ≥ 400，不放行任何警告（Rive 棄用警告放行數為 0，`e2e/main-flow.spec.ts` 斷言 `allowedCount` 為 0；見 `e2e/helpers.ts`），出現即判失敗。故障注入測試另外只容許該故障預期之訊息（`riv-corrupt` 為 Runtime 的 `Bad header`／`The file failed to load`，其餘為 404）。

**WebGL 後端**：Windows 預設以 ANGLE D3D11 使用實體 GPU（headless），非 Windows 平台使用 SwiftShader。實測 SwiftShader 軟體 WebGL2 會在 Rive 繪製時輸出「GL Driver Message … GPU stall due to ReadPixels」效能警告，依上述規則會判失敗；需要時可設 `VS_GL=swiftshader` 改用軟體渲染。`VS_HEADED=1` 改用有頭模式。

證據（JSON、截圖）寫入 `test-results/_tmp/web-vertical-slice/evidence/`（已被 `.gitignore` 忽略，可用 `VS_EVIDENCE_DIR` 覆寫）。

純 TS 單元測試（`test/*.test.ts`，由根目錄 `pnpm test` 執行）：檢視層、合成管線（以真實母片驗證全部 20 組 seed 之暫代警告＝夾具、各錯誤路徑）、Rive 舞台控制器（假 Runtime：成功與各錯誤路徑皆釋放資源）、原始碼守門（不寫死色碼／尺寸、Rive import 邊界、舞台寫入只在 `stage-controller.ts`、已領養存檔不得自行寫入、不用隨機數、字型 SHA-256、localStorage 只在 `session-store.ts`、`src/` 不 import 夾具、不用 `console.warn`／`console.error`），以及 R1 App 層測試（`test/r1-app.test.ts`）。

## 5. R1 每日 3 胎、本機存檔與測試工具（#212 PR-3）

- **資料來源（live）**：`src/main.tsx` 以 `content/` 設定 JSON 經 `src/boot/live-source.ts`（`buildLiveSource`，內部使用 `@shinuan/config-loader/pure` 驗證）組成 `CORE-SIM`；驗證失敗顯示致命錯誤畫面（`data-testid="fatal-error"`）。預設 seed 由 `createSeedProvider()`（`src/view-model/r1.ts`）依本次時鐘樣本的 wallMs 產生 `live-<wallMs 36 進位>-<序號>`，不使用隨機數。
- **R1 紀錄**：以 `src/platform/session-store.ts` 存於 localStorage（鍵 `ADOPTION_SESSION_STORAGE_KEY` ＝ `shinuan.vslice.adoptionSession.v1`）；每次動作經 `commitFlowResult` 先存檔再生效，存檔失敗以 `SESSION_PERSIST_FAILED` 顯示；存檔進行中 `createFlowDriver`（`src/view-model/r1.ts`）回 `busy`，不再派發下一個動作。這是垂直切片的 R1 紀錄，不是正式存檔；不改正式存檔格式，與正式存檔的併入留待後續（ADR-007）。
- **畫面**：「今日剩餘 n／3 胎」（測試模式時為「今日胎數：不限（測試模式）」）；有待領養胎時，啟動直接導向育兒房（同一胎、不扣次數）；離開育兒房先出「離開育兒房」確認框，確認後該胎即放棄，因此中控台不會同時存在待領養胎、按「誕生」也不再出放棄確認框；命名視窗顯示小貓的個性，不提示其餘兄弟姊妹（Master PRD v2.1.40）。確認框原文取自 S1-04 §4 第 4 點（`src/view-model/r1.ts` `ABANDON_CONFIRM_TEXT`）。
- **測試工具旗標**（`src/platform/test-tools.ts`）：`import.meta.env.DEV` 為真（`corepack pnpm vs:web` 的開發伺服器），或建置時設定 `VITE_SHINUAN_TEST_TOOLS=1`，才允許測試工具；正式建置（`vite build`）兩者皆未設定時為假。
- **測試工具使用方式**（旗標為真時）：展開頁面底部「🔧 診斷面板」→「測試工具」區有兩個按鈕。「開啟測試模式（不限胎數）」切換測試模式（再按一次關閉並恢復每日 3 胎），開啟時全畫面顯示橫幅「測試模式：不限胎數」；「清除育種紀錄」先出確認框，確認後清除今日胎數與待領養胎（E2E 驗證清除後測試模式旗標仍保留，見 `e2e/r1.spec.ts`）。旗標為假時，測試工具與橫幅不渲染，即使 localStorage 預先寫入 `testMode:true` 也不顯示橫幅、仍受每日上限（`e2e/test-tools-prod.spec.ts`）。
- **紀錄損壞**：開發測試版顯示錯誤與「清除並重新開始」且不覆寫原文；非開發測試版視為新玩家，`reason` 只記入 debug 資訊（`window.__vs` 的 boot info），不輸出 console warning／error。`localStorage` 讀取本身拋錯時顯示「讀取育種紀錄失敗，請重新載入頁面再試。」與「重新載入」鈕（`src/main.tsx`）。
- **已知限制（ADR-007「已知限制」）**：
  - L-1 重開機後無法比對（D3 已接受）；之後調回正確時間會被既有回撥規則鎖住，直到真實時間追上。Web 沒有重開機識別資料，`monotonic` 恆為 `null`（`src/platform/clock.ts`）。
  - L-2 Web 不偵測調快（Q18 A）：`sampleClock()` 只取 `Date.now()` 與時區，`monotonic: null`，沒有單調時鐘可比對。
  - L-3 清除瀏覽器網站資料會清空育種紀錄；伺服器時間方案留待日後。
  - L-4 Root 或其他修改儲存內容的手段（例如自行編輯 localStorage）不在防護範圍內。
- 其他說明：診斷面板的 seed 下拉在存檔進行中或確認框開啟時仍可更動（只記住 seed，不即時重建）。

## 6. 已知限制

- 兩個分頁同時開著同一隻貓：每次結算前先載入另一頁的最新進度；只有兩頁在同一瞬間寫入時，後寫入者會蓋掉前者那一次互動。
- 卡片靜態圖版面為本 App 推導值（見第 1 節），`.riv` 骨架改變時須人工同步。
- 小貓的鼻頭與肉球使用 `genetics.noseColor`／`pawPadColor`（#391 裁定 M-391-1，取代 PO D2 第 5 點）；沒有這兩項資料的舊存檔，以及只有外觀資料的父母與代表花色圖，使用合成器預設色。
- Rive 控制已改為 ViewModel Data Binding（ADR-004 第 2a 單），不再使用 State Machine Inputs；E2E 斷言不放行任何棄用警告。
- 部分符號（↺ ✧ 與 emoji）不在 jf open 粉圓字集內，由字型堆疊之備援字型顯示。
- 日常使用為開發伺服器（Vite dev，直接讀取 Repo 內唯讀資產）；`vite build` 僅供 E2E 的 production 專案驗證正式建置行為（測試工具與橫幅不渲染、每日上限、損壞紀錄視為新玩家；`playwright.config.ts`、`e2e/test-tools-prod.spec.ts`），未提供部署（不在本單範圍）。

## 7. 日後 Android（#125）成本紀錄（PO D2 E4）

本 App 採 React DOM，畫面層（`src/screens/`、`src/components/`、`src/App.tsx`、CSS）使用 DOM 元素與 CSS，**Android（React Native）須重寫畫面層**。可直接共用、無需重寫的部分：

- `@shinuan/adoption-flow`（流程狀態、夾具與 live 資料來源、R1 紀錄）、`@shinuan/cat-compositor`（合成）——兩者主入口皆為零平台 I/O（Node 專用工具在 `./node` 子路徑）。
- `src/view-model/` 之純 TS 檢視層邏輯（標籤對照、F-5 文案、機率條區段、seed 清單、卡片版面、R1 剩餘胎數與確認判斷）；目前位於本 App 內，#125 若要共用需另行決定搬遷位置（本單不搬）。
- `content/ui/ui-tokens.v1.json` 數值正本（React Native 需另寫 token → StyleSheet 轉換）。

需在 Android 端重寫或替換的部分：畫面元件與版面、`src/compositing/browser-codec.ts`（瀏覽器 PNG 解碼／編碼）、`src/rive-stage/`（改用 `@rive-app/react-native`）、`src/platform/`（localStorage 存檔、時鐘取樣、測試工具旗標）、字型載入方式。
