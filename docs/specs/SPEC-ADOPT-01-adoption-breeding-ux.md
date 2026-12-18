# 拾暖伴伴－領養繁育流程操作手冊與 PM 功能規格書（SPEC-ADOPT-01）

- **Spec ID：** `SPEC-ADOPT-01`（父母選配與暖暖育兒房領養流程）
- **唯一正式規格依據：** `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`（**Master PRD v2.1.33**，§3.1、§3.2、§8.A.5、§8.D、§8.E.2 TC-10）
- **關聯架構決策：**
  - `docs/decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md`（U-2／U-3／U-4／U-6 候選貓房與產房目標動線；F-2／U-7 已解除、F-5 缺件暫代）
  - `docs/decisions/ADR-007-adoption-live-source-and-r1-persistence.md`（執行期 `CORE-SIM` 42 隻預設父母全面開放、R1 每日 3 胎跨重啟本機持久化與 Android 單調時鐘防調快保護）
- **追蹤總單與子單：** Issue `#230`（總單）→ `#231`（美術入庫與規格歸檔）、`#232`（配對中控台與代表色預覽）、`#201`（爸爸／媽媽貓屋）、`#238`（中控台與貓屋 UI 視覺精修規格同步）、`#202`（暖暖育兒房與命名彈窗）
- **核心技術原則：** 複用全專案唯一 7 層 2D 貓咪渲染器＋`colorParams` 動態著色，不繪製獨立父母寫真立繪；全數 42 隻預設父母（18 公 × 24 母＝432 組配對）由 `content/genetics/preset-parents.v1.json` 驅動。

> **PO 2026-12-13／2026-12-14 範圍與視覺精修裁定（本輪垂直切片適用）：**
> 1. **「怎麼挑爸媽？」教學彈窗（`FEAT-HUB-03`）：** 本輪**暫時隱藏**，列為後續選配增強；對應圖示 `ico_12_guide_book.png`（`ICO-12`）已先行入庫至 `assets/scene/adoption-icons/ico_12_guide_book.png` 備用。
> 2. **`MOD-ADOPT-04` 確認領養（`CONFIRM_NAME`）：** 本輪維持現行垂直切片範圍（於記憶體結案並產出 `AdoptedPet`），正式 SQLite 存檔與 `GameEngine`（`adoptNewPet`）照護接線留待 **Phase C**。
> 3. **中控台與貓屋 UI 視覺精修（`#238`，2026-12-14 目視定案）：** 中控台補齊爸媽身分角標與「點此更換 ▾」、單一精簡胎數膠囊與「機率條在上 → 5 格 `50%` 正圓柔霧框在下」版面順序；貓屋改為單行頂部（直接置放品種下拉膠囊，不顯示「爸爸／媽媽貓屋」字樣與隻數）、單房隱藏頁碼與箭頭、選中貓採暖金頒獎聚光燈光束 Focus、固定高度抽屜卡＋捲軸與精巧右下確認按鈕。

---

## 一、領養繁育流程操作手冊

**整體動線總覽：**
拾起你我緣分（配對中控台 Hub，預設推薦爸媽） ⇄ 爸爸貓屋／媽媽貓屋（房內切品種＋多房間切換） ➔ 點擊「迎接新生命 🐾」 ➔ 暖暖育兒房（3～5 隻小貓挑選／重抽保護） ➔ 點擊「成為我的伴伴 ♥」確認與命名 ➔ 進入主房間

### Step 1：進入「拾起你我緣分」（配對中控台）

*（對應第四章示意圖 1：拾起你我緣分）*

1. **預設推薦配對：** 首次進入時，系統自動預載一組推薦爸媽（例如：爸爸「奶油加菲」、媽媽「玳瑁加菲」）；頂部僅顯示單一「拾起你我緣分」標題（不重複出現）與右上精簡迷你胎數膠囊。左右卡片左上明確標示 `♂ 爸爸`（淺藍膠囊）／`♀ 媽媽`（柔粉膠囊）、右上顯示已選定勾勾（`ICO-05`），呈現貓咪名字與關鍵基因標籤（如「隱性重點色」、「隱性長毛」），卡片底緣附低調提示「點此更換 ▾」，讓首次進入的玩家一眼看懂兩張卡分別代表爸爸／媽媽且可點擊更換。
2. **檢視基因預告：** 畫面中段先顯示「這對爸媽的寶寶預測」三段式機率條（像爸爸色／像媽媽色／驚喜新色），**機率條正下方**並排 **5 個 `50%` 正圓形圓框（3 實框＋2 虛線框）**：
   - 前 3 格為**實線正圓柔霧毛玻璃／柔化微馬賽克圓框（`VFX-05`）**，代表每胎保底誕生 3 隻並隱約透出最高機率的 3 種花色色塊。
   - 後 2 格為**淡色虛線正圓框＋小問號**，代表有機會多誕生第 4、第 5 隻小寶貝與驚喜新色，既能一眼看懂 3～5 隻的誕生規則，又能保留進暖暖育兒房開箱的期待感且不提前破梗。
3. **快速教學（本輪暫時隱藏）：** 原設計於底部提供「怎麼挑爸媽？」入口開啟簡短圖文說明彈窗（介紹顯性／隱性花色與毛長遺傳概念）；依 PO 2026-12-13 裁定，**本輪暫時隱藏該入口與彈窗**，列為後續選配增強（`ico_12_guide_book.png` 先行入庫備用）。
4. **決定下一步：**
   - 若滿意預設配對，直接點擊底部「迎接新生命 🐾」進入暖暖育兒房。
   - 若想親自挑選，點擊左側「爸爸卡片」或右側「媽媽卡片」，分別進入對應的爸爸貓屋或媽媽貓屋。

### Step 2：在「爸爸貓屋／媽媽貓屋」挑選心儀父母

*（對應第四章示意圖 2：爸爸貓屋／媽媽貓屋）*

1. **瀏覽與切換品種：** 進入爸爸／媽媽貓屋後，頂部採精簡單行配置：左上角為返回鍵 `←`，中央直接置放品種下拉膠囊（膠囊左側配小 `♂` / `♀` 徽章，**不另寫「爸爸貓屋／媽媽貓屋」標題字樣**，亦**不顯示候選隻數**，例如 `♂ 異國短毛（加菲）▾`）。點擊即可直接切換 6 大基礎品種（米克斯、曼赤肯、布偶、英短、異國短／長毛、緬因），不需退回額外的選單頁。
2. **切換多間房：** 若該品種候選貓超過單房上限（每房最多 5 隻），畫面左右兩側顯示手繪切換箭頭 `<` `>`（首頁隱藏左箭頭、末頁隱藏右箭頭）並搭配極小分頁點點（`● ○`）切換房間；若該品種僅 1 間房（`≤ 5` 隻），則**完全隱藏頁碼（「房間 1/1」）與左右箭頭**，保持畫面開闊清爽。
3. **互動與檢視個體：** 直接點擊房內正在活動的貓咪，或點擊底部圓形頭像列，選中的貓咪會亮起**暖金頒獎聚光燈光束**、微放大並置頂、腳下亮起加粗粉紅光圈、頭頂冒出愛心（未選中貓微降透明度以拉開主次）；底部**固定高度**抽屜資訊卡同步更新該貓名稱與基因標籤（標籤超出高度時支援垂直捲動）。
4. **確認返回配對中控台：** 點擊底部資訊卡右下角精巧膠囊主按鈕「選牠當爸爸 🐾」（或「選牠當媽媽 🐾」），立即返回「拾起你我緣分」，機率條與花色預覽圓框隨即動態重算；若點擊左上角返回鍵 `←`，則不變更原本已選的父母。

### Step 3：進入「暖暖育兒房」迎接一胎小貓

*（對應第四章示意圖 3：暖暖育兒房）*

1. **觀看同胎小貓：** 按下「迎接新生命 🐾」並經過短暫過場動畫後，進入「暖暖育兒房」；已選中的爸爸與媽媽會在背景溫馨陪伴，地面與跳台間誕生 3～5 隻同胎小貓。
2. **逐隻檢視資訊：** 點擊房內任一小貓或底部圓形頭像列，選中的小貓亮起粉紅光圈與愛心，底部資訊卡顯示：
   - 性別標籤（`♂ 男寶` / `♀ 女寶`）
   - 外觀描述（如「玳瑁・短毛」）
   - 神秘習慣提示（若具備隱藏小怪癖，僅顯示「✨ 有神秘小習慣」，不透露數量與內容）
   - 若該隻小貓觸發 2% 罕見 XXY 公三花／公玳瑁彩蛋，畫面會彈出專屬祝賀徽章與閃亮特效。
3. **尋找下一段緣分（R1 每日 3 胎限制）：**
   - 點擊「尋找下一段緣分」時，系統先跳出溫馨確認彈窗：「此胎貓咪將由其他玩家領養，確定要尋找下一段緣份嗎？」
   - 確認後將扣除當日免費胎數（右上角進度更新，例如 `1/3 胎` ➔ `2/3 胎`），可選擇「同對爸媽再生一胎」或「返回拾起你我緣分換爸媽」。
   - 當進度達到 `3/3 胎`（當日額度用完）時，「尋找下一段緣分」按鈕自動鎖定反灰並提示明日重置，強制保留第 3 胎供玩家完成領養，絕不卡死新手。

### Step 4：確認領養與命名

1. 選定有眼緣的小貓後，點擊「成為我的伴伴 ♥」。
2. **兄弟姊妹提醒：** 因 MVP 預設帳號總免費擁有上限為 1 隻，確認前彈出溫馨提示：「若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養」。
3. **命名與鎖定：** 輸入貓咪名字（1～12 字元），確認送出後鎖定外觀、`seed` 與 `fatherPetId`／`motherPetId`，完成領養並進入主房間（本輪垂直切片於記憶體結案產出 `AdoptedPet`，正式 SQLite 存檔與 `GameEngine` 照護接線留待 Phase C）。

---

## 二、PM 功能規格書（Feature Spec）

- **交付階段：** Phase B 垂直切片（第一版已完成核心狀態與卡片介面驗證，本階段接續實作配對中控台、爸爸／媽媽貓屋與暖暖育兒房完整場景互動）

### 2.1 畫面清單與路由結構（Screen Inventory）

| 畫面代碼 | 畫面名稱 | 定位 | 進場來源 | 出場目標 |
| :--- | :--- | :--- | :--- | :--- |
| `SCR-ADOPT-01` | 拾起你我緣分 | 配對中控台（Hub） | 新手領養入口／育兒房重選爸媽 | 爸爸貓屋、媽媽貓屋、暖暖育兒房（教學彈窗本輪隱藏） |
| `SCR-ADOPT-02A` | 爸爸貓屋 | 公貓挑選場景 | 配對中控台點擊爸爸卡片 | 返回配對中控台（帶回新 `fatherParentId`） |
| `SCR-ADOPT-02B` | 媽媽貓屋 | 母貓挑選場景 | 配對中控台點擊媽媽卡片 | 返回配對中控台（帶回新 `motherParentId`） |
| `SCR-ADOPT-03` | 暖暖育兒房 | 同胎 3～5 隻挑貓場景 | 配對中控台點擊「迎接新生命」 | 命名彈窗、配對中控台（放棄重抽） |
| `MOD-ADOPT-04` | 領養命名與確認彈窗 | 命名與最終鎖定 | 暖暖育兒房點擊「成為我的伴伴」 | 主房間（`HomeScreen`） |

### 2.2 核心功能規格與例外處理（Functional Spec & Edge Cases）

#### 2.2.1 拾起你我緣分（`SCR-ADOPT-01`）

- **預設父母載入與辨識規則：** 首次進入時，由設定檔取預設推薦組（或 `exotic` 預設公母組，需保證兩者分別為合法 `male` / `female`）；若玩家由暖暖育兒房「尋找下一段緣分」返回，則保留上一輪所選父母，方便玩家僅替換其中一方。頂部僅保留單一「拾起你我緣分」標題（不重複顯示）；左右卡片左上明確標示 `♂ 爸爸`（淺藍膠囊）／`♀ 媽媽`（柔粉膠囊）並於底緣附「點此更換 ▾」低調提示。
- **每日胎數標示口徑：** 右上角以**單一精簡迷你膠囊**顯示「🐾 今日 X/3 胎」（縮小字級與視覺佔比，**不得**於下方再重複出現第二行「今日剩餘 X/3 胎」文字；暖暖育兒房顯示「今日第 X/3 胎」），維持標題列排版透氣並避免玩家混淆「已用」與「剩餘」。
- **動態基因預告計算與版面順序：** 任一方父母變更時，依 9 基因座孟德爾模型計算「像爸爸色 % / 像媽媽色 % / 驚喜新色 %」，三段總和固定 `100%`；中段標題寫「這對爸媽的寶寶預測」，**三段式機率條置於上方、下方緊接 5 格 `50%` 正圓形橫排預覽（3 實線框＋2 虛線框）**，尺寸與貓屋／暖暖育兒房底部 5 顆頭像列一致：
  - 前 3 格實線正圓框直接複用 7 層 2D 貓咪渲染器產生最高機率的 3 種代表花色頭像，並由雙端前端即時套用**柔霧毛玻璃（Soft Blur）或低對比柔化微馬賽克濾鏡（`VFX-05`）**（疊加淡奶油柔霧覆蓋層以貼合繪本畫風，零額外美術成本）。
  - 後 2 格為**淡色虛線正圓框＋手繪小問號**，代表額外誕生名額與驚喜新色，直覺傳達「每胎保底 3 隻、最多 5 隻」的規則並杜絕透過換爸媽洗 5 隻的漏洞。
  - 此設計未來可自然延伸為圖鑑解鎖機制（未遇過的花色顯示柔霧／微馬賽克，已誕生過的花色顯示清晰頭像）。
- **防呆規則：** 若當日已用完 3 胎且尚有一胎未領養（例如 App 異常關閉重開），進入「拾起你我緣分」時不允許再次呼叫誕生新胎，應直接導回最後保留的第 3 胎暖暖育兒房。
- **快速教學彈窗（本輪隱藏）：** 依 PO 2026-12-13 裁定，「怎麼挑爸媽？」教學彈窗（`FEAT-HUB-03`）於本輪暫時隱藏，不顯示入口與彈窗，列為後續選配增強；`ico_12_guide_book.png` 保留於資產目錄備用。

#### 2.2.2 爸爸貓屋／媽媽貓屋（`SCR-ADOPT-02A / 02B`）

- **精簡單行頂部與品種切換器：** 頂部採單行配置（左上 `←` 返回鍵＋中央直接置放品種下拉膠囊，膠囊左側配小 `♂` / `♀` 徽章辨識爸爸／媽媽身分，**不顯示「爸爸貓屋／媽媽貓屋」標題字樣**）。點擊展開 6 大品種選擇清單，**僅顯示品種中文名（不顯示候選隻數）**；進房預設開啟中控台目前所選父母所屬品種並聚焦該貓，手動切換品種後進入該品種第 1 頁並自動聚焦該房第 1 隻貓。
- **分頁邏輯與頁碼隱藏：** 每間房固定最多容納 5 隻貓（對應 5 個預設家具互動錨點）；若該品種 `<= 5` 隻（僅 1 間房），**完全隱藏房間頁碼（「房間 1/1」）與左右切換箭頭 `<` `>`**；超過 5 隻（多間房）時始顯示左右切換箭頭（首頁隱藏左箭頭、末頁隱藏右箭頭）並搭配極小點點指示器（`● ○`）。
- **雙向選取連動與 Focus 強化：** 點擊房間內的貓咪本體或點擊底部頭像列，兩者狀態必須 100% 同步；選中貓呈現**暖金頒獎聚光燈光束（`VFX-01`）**＋微放大（`1.12x`）置頂＋加粗粉紅光圈＋頭頂愛心（`ICO-07`）；未選中貓維持 `opacity: 1` 不透明（僅以聚光燈＋微放大＋粉紅光圈＋頭頂愛心標示選中，避免淺色貓透出背景）。
- **固定高度底部資訊卡與精巧主按鈕：** 底部抽屜資訊卡採**固定高度**（不隨基因標籤多寡上下跳動），基因標籤區超出高度時支援垂直捲動（Web 附細緻捲軸、Android 採 `ScrollView`）；確認主按鈕（「選牠當爸爸／媽媽 🐾」）縮小為精巧圓角膠囊（高度約 `40–44px`、寬度依文字自適應），固定對齊於資訊卡右下角。
- **性別隔離與資料不變量：** 爸爸貓屋僅載入 `gender === "male"`（18 隻），媽媽貓屋僅載入 `gender === "female"`（24 隻），共 432 組配對皆全面開放；公貓清單依規則絕不包含三花或玳瑁；美術缺件依 F-5 以最接近之已繪製部位暫代並顯示警告，不因美術缺件過濾父母或禁止配對。

#### 2.2.3 暖暖育兒房（`SCR-ADOPT-03`）

- **同胎數量與站位：** 畫面頂部標題顯示「暖暖育兒房」，下方接「✨ 誕生了 X 隻小貓！」。依規則誕生 3～5 隻小貓（3 隻 `30%`／4 隻 `40%`／5 隻 `30%`），動態對應暖暖育兒房內預先規劃的 5 個互動錨點（3 隻時取前 3 個重心錨點，避免畫面偏斜）；父母固定於背景軟墊與跳台錨點呈現陪伴動態。
- **神秘小習慣遮罩（嚴格合規）：** 前端僅讀取 `AdoptionKittenPreview.hasHiddenQuirks`（`boolean`）；為 `true` 時顯示「✨ 有神秘小習慣」膠囊，為 `false` 時隱藏該膠囊，**嚴禁顯示怪癖數量、名稱或效果**。
- **E1 稀有彩蛋（2% XXY 公三花／公玳瑁）：** 若 `easterEggs` 包含 `rare_male_calico` 或 `rare_male_tortoiseshell`，該小貓頭像與資訊卡顯示專屬金色閃亮徽章（`ICO-10`），初次點中時觸發祝賀橫幅（如「幸運彩蛋！極罕見的招財公三花誕生了！」）與金色粒子特效（`VFX-04`）。
- **R1 每日 3 胎與防時鐘異常：**
  - 狀態依 `ADR-007` 本機持久化（Android `AsyncStorage`／Web `localStorage`），對齊 `DailyLimits.littersGeneratedToday` 與 `lastLitterGeneratedAt`（依本地日期 `YYYY-MM-DD` 跨日重置；偵測時鐘回撥不重置；Android 另以單調時鐘偵測同一次開機 `drift > 3,600,000` ms 回傳 `CLOCK_FORWARD_JUMP`）。
  - 第 1、2 胎可點擊「尋找下一段緣分」，點擊後先彈出確認框（「此胎貓咪將由其他玩家領養，確定要尋找下一段緣份嗎？」），確認後可選「同對爸媽再生一胎」或「返回拾起你我緣分換爸媽」。
  - 第 3 胎時，該按鈕反灰鎖定（Tooltip 提示「今日免費 3 胎已用完，這胎寶貝會一直等你帶回家喔！」），確保零卡死。

#### 2.2.4 領養確認與命名（`MOD-ADOPT-04` 成為我的伴伴）

- **兄弟姊妹提示：** 若同胎尚有未選中小貓且玩家帳號無多養槽位（`AdoptionSlotPolicy.maxFreeOwnedPets === 1`），確認彈窗必須顯示「若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養」。
- **名稱校驗：** 長度限制 1～12 字元，去除前後空白，不可為空字串；提供「隨機取名 🎲」（`ICO-11`）按鈕降低命名門檻。
- **資料寫入與階段邊界（PO 2026-12-13 裁定）：**
  - **本輪垂直切片範圍（Phase B）：** 確認後於 `packages/adoption-flow` 記憶體結案並產出 `AdoptedPet`（鎖定 `appearance`、`seed`、`fatherPetId`、`motherPetId`、`name` 等欄位）並進入 `HomeScreen`。
  - **後續正式接線（Phase C）：** 寫入正式 `PetState`（含 `quirks`、`discoveredQuirks: []`）、SQLite 持久化與 `GameEngine`（`adoptNewPet`）照護循環留待 Phase C 統一接通。

### 2.3 驗收標準（Acceptance Criteria）

- **AC-01（中控台流暢度）：** 從「拾起你我緣分」進入爸爸貓屋切換 2 個不同品種並選定新爸爸返回，中控台機率條與 5 格代表色預覽於 `300ms` 內同步更新。
- **AC-02（多房間與頭像連動）：** 當某品種 `≤ 5` 隻時完全隱藏房間頁碼與左右箭頭；超過 5 隻時左右切換箭頭與分頁指示切換正常；點擊貓屋內貓咪與底部頭像列皆能 100% 同步切換聚光燈光束、光圈、愛心與固定高度抽屜卡之基因標籤（超出可捲動）。
- **AC-03（怪癖遮罩合規）：** 檢查暖暖育兒房畫面與前端 ViewModel，確認僅傳遞 `hasHiddenQuirks`，無任何怪癖名稱、數量或效果外洩。
- **AC-04（R1 3 胎上限與不卡死）：** 連續放棄第 1、2 胎皆跳出「此胎貓咪將由其他玩家領養」確認框；進入第 3 胎後「尋找下一段緣分」按鈕反灰不可點擊，且殺掉 App 重開後仍能直接回到第 3 胎暖暖育兒房完成領養。
- **AC-05（彩蛋與命名）：** 透過固定 Seed 觸發 `rare_male_calico` 時正確顯示金色徽章、祝賀提示與粒子特效；命名輸入 0 字元或 13 字元時阻擋送出，隨機取名與輸入合法 1～12 字元後成功完成領養並進入主房間。

---

## 三、美術資源與小 Icon 清單（Art & UI Asset Inventory）

全案統一採手繪色鉛筆／粉彩繪本風格（主線條深棕 `#3A281E`、暖奶油底色 `#FBF4EA`、柔粉主按鈕 `#E8A6A0`），以確保與既有設計稿視覺一致。所有入庫素材均登錄於 `assets/scene/manifest.json`。

### 3.1 場景與背景素材（Backgrounds）

| 編號 | 資源名稱 | 規格／比例 | Repo 入庫路徑 | 內容說明與狀態 |
| :--- | :--- | :--- | :--- | :--- |
| `BG-01` | 配對中控台暖奶油底紋 | `768×1376` 8-bit RGB PNG（9:16 滿版） | `assets/scene/backgrounds/room_bg__breeding_hub.png` | ✅ 已入庫（`batch-08`／`#231`）｜暖奶油紙紋底色與邊角小爪印／星星，中央留白供 UI 卡片使用 |
| `BG-02` | 爸爸貓屋背景 | `768×1376` 8-bit RGB PNG（9:16 滿版） | `assets/scene/backgrounds/room_bg__father_room.png` | ✅ 已入庫（`batch-07`／`#215`）｜空房無貓無 UI，含窗邊軟墊、紙箱、奶油黃圓地毯、多層跳台，預留 5 個站位錨點 |
| `BG-03` | 媽媽貓屋背景 | `768×1376` 8-bit RGB PNG（9:16 滿版） | `assets/scene/backgrounds/room_bg__mother_room.png` | ✅ 已入庫（`batch-07`／`#215`）｜空房無貓無 UI，含窗邊軟墊、鼠尾草綠編織籃、柔粉圓地毯、頂窩跳台，預留 5 個站位錨點 |
| `BG-04` | 暖暖育兒房背景 | `768×1376` 8-bit RGB PNG（9:16 滿版） | `assets/scene/backgrounds/room_bg__litter_room.png` | ✅ 已入庫（`batch-07`／`#215`）｜空房無貓無 UI，含奶油大軟窩、粉藍食水碗、矮抓柱、老鼠玩具箱、毛線球，預留 2 父母位＋5 小貓位 |

### 3.2 貓咪動態與頭像渲染（Cat Assets）

| 編號 | 資源名稱 | 實作方式 | 說明 |
| :--- | :--- | :--- | :--- |
| `CAT-01` | 父母與小貓全身動態 | 複用 7 層 2D 貓咪渲染器＋`colorParams` | 依 `PresetParentCat` 與 `PetAppearance` 即時著色，搭配房內 5 種預設姿勢（伸懶腰、睡覺、探頭、撲毛球、端坐） |
| `CAT-02` | 底部圓形頭像縮圖 | 複用貓咪頭部圖層裁切（或即時渲染） | 用於爸爸貓屋、媽媽貓屋與暖暖育兒房底部 5 顆選擇列；「拾起你我緣分」前 3 格實線預覽圓框亦複用此渲染結果，並由前端即時套用柔霧毛玻璃／微馬賽克濾鏡 |
| `CAT-03` | 配對中控台父母立繪卡 | 複用 7 層渲染器（端坐正面姿勢） | 顯示於 `SCR-ADOPT-01` 爸爸／媽媽卡片內，零額外手繪立繪成本 |

### 3.3 UI 元件與框架（UI Components，前端實作）

| 編號 | 元件名稱 | 狀態變體 | 用途 |
| :--- | :--- | :--- | :--- |
| `UI-01` | 父母卡片框 | 預設／點擊按壓 | 「拾起你我緣分」左右兩張父母展示卡（含左上 `♂ 爸爸`／`♀ 媽媽` 身分標籤、右上打勾、底緣「點此更換 ▾」與柔光陰影） |
| `UI-02` | 底部資訊抽屜卡 | 固定高度單一圓角大卡（標籤區可捲動） | 貓屋與暖暖育兒房底部白色奶油固定高度圓角資訊面板（基因標籤超出時垂直捲動，確認按鈕對齊右下角） |
| `UI-03` | 主按鈕（Primary CTA） | 預設柔粉／按壓／反灰鎖定 | 「迎接新生命 🐾」、精巧膠囊版「選牠當爸爸／媽媽 🐾」、「成為我的伴伴 ♥」 |
| `UI-04` | 次按鈕（Secondary CTA） | 預設奶油描邊／按壓／反灰鎖定 | 「尋找下一段緣分」 |
| `UI-05` | 基因與特徵膠囊（Tag Pill） | 暖黃、淡綠、柔粉、淺藍、金閃（彩蛋） | 顯示「隱性重點色」、「稀釋奶油色」、「♂ 爸爸候選」、「♀ 女寶」、「✨ 有神秘小習慣」 |
| `UI-06` | 三段式色鉛筆機率條 | 動態寬度填色（白／暖黃／柔粉） | 「拾起你我緣分」「這對爸媽的寶寶預測」機率條（含手繪斜線筆觸質感） |
| `UI-07` | 圓形頭像框 | 未選中（細白框）／選中（柔粉發光雙環）／保底實線框（柔霧底）／機率虛線框（淡色虛線描邊） | 貓屋與暖暖育兒房底部 5 格頭像列，以及「拾起你我緣分」3 實框＋2 虛線框預覽列（三畫面統一 5 格橫排視覺節奏） |
| `UI-08` | 確認與命名彈窗框 | 通用繪本風對話框＋文字輸入框 | 放棄重抽提示、兄弟姊妹提示、命名輸入（教學框本輪隱藏） |

### 3.4 小 Icon、徽章與微互動貼紙清單（Icons & Badges）

**實作分工與入庫狀態：** 全數 14 顆手繪小 Icon 與微互動貼紙均採手繪色鉛筆／乾粉彩繪本風格 AI 產圖（統一 `#3A281E` 暖深棕圓角線稿與淡奶油貼紙外緣，純綠幕 `#00FF00` 去背切割為 `512×512` 透明 RGBA PNG），分為 `P-06`（6 合 1 導覽與性別徽章）與 `P-05`（8 合 1 繪本特色徽章與貼紙），已於 `#231`（`batch-08`）全數入庫至 `assets/scene/adoption-icons/` 並登錄於 `assets/scene/manifest.json`。

| 編號 | Icon 名稱 | 建議顯示尺寸 | Repo 入庫路徑（`512×512` RGBA） | 出現畫面 | 用途與來源 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ICO-01` | 手繪返回箭頭 `←` | 24×24 | `assets/scene/adoption-icons/ico_01_back_arrow.png` | 全畫面左上角 | 返回上一頁（✅ 已入庫｜`P-06`） |
| `ICO-02` | 左右切換箭頭 `<` `>` | 32×32 | `assets/scene/adoption-icons/ico_02_room_chevron_left.png` | 貓屋左右兩側 | 切換同品種多間貓屋（多房分頁切換，可水平鏡像共用；✅ 已入庫｜`P-06`） |
| `ICO-03` | 下拉箭頭 `▾` | 16×16 | `assets/scene/adoption-icons/ico_03_breed_dropdown.png` | 貓屋品種膠囊 | 提示玩家可點擊切換 6 大品種（✅ 已入庫｜`P-06`） |
| `ICO-04a` | 男生性別徽章 `♂` | 16×16 | `assets/scene/adoption-icons/ico_04a_gender_male.png` | 配對中控台、貓屋、暖暖育兒房 | 淺藍圓底搭配 `♂` 符號，標示爸爸與男寶（✅ 已入庫｜`P-06`） |
| `ICO-04b` | 女生性別徽章 `♀` | 16×16 | `assets/scene/adoption-icons/ico_04b_gender_female.png` | 配對中控台、貓屋、暖暖育兒房 | 柔粉圓底搭配 `♀` 符號，標示媽媽與女寶（✅ 已入庫｜`P-06`） |
| `ICO-05` | 已選中打勾徽章 `✓` | 20×20 | `assets/scene/adoption-icons/ico_05_selected_check.png` | 「拾起你我緣分」卡片右上角 | 柔粉圓底白勾，標示該父母欄位已選定（✅ 已入庫｜`P-06`） |
| `ICO-06` | 貓爪印 🐾 | 20×20 | `assets/scene/adoption-icons/ico_06_cat_paw.png` | 配對中控台、貓屋按鈕與胎數膠囊 | 強化貓咪主題按鈕與「迎接新生命」儀式感（✅ 已入庫｜`P-05`） |
| `ICO-07` | 實心愛心 ♥ / 雙愛心 | 20×20 | `assets/scene/adoption-icons/ico_07_double_heart.png` | 暖暖育兒房「成為我的伴伴」按鈕、選中貓頭頂 | 表達喜愛與領養決定（✅ 已入庫｜`P-05`） |
| `ICO-08` | 閃亮雙星 ✨ | 18×18 | `assets/scene/adoption-icons/ico_08_sparkle_stars.png` | 「拾起你我緣分」標題、暖暖育兒房「誕生了 X 隻小貓」、「有神秘小習慣」 | 標示驚喜、誕生與隱藏小怪癖（✅ 已入庫｜`P-05`） |
| `ICO-09` | 驚喜問號／星光徽章 | 24×24 | `assets/scene/adoption-icons/ico_09_mystery_question.png` | 「拾起你我緣分」第 4、5 格虛線圓框 | 疊加於第 4、5 格淡色虛線圓框中央，提示有機會額外誕生第 4、5 隻小貓與未知驚喜花色／稀有特徵（✅ 已入庫｜`P-05`） |
| `ICO-10` | 幸運彩蛋皇冠／星芒徽章 | 24×24 | `assets/scene/adoption-icons/ico_10_easter_egg_crown.png` | 暖暖育兒房（觸發 2% XXY 彩蛋時） | 專屬標記罕見招財公三花／公玳瑁（✅ 已入庫｜`P-05`） |
| `ICO-11` | 隨機骰子 🎲 | 20×20 | `assets/scene/adoption-icons/ico_11_random_dice.png` | 命名彈窗 | 一鍵隨機幫小貓取名（✅ 已入庫｜`P-05`） |
| `ICO-12` | 說明小問號／書本 | 18×18 | `assets/scene/adoption-icons/ico_12_guide_book.png` | 「拾起你我緣分」（後續選配） | 引導查看遺傳小知識（✅ 已入庫｜`P-05`；**本輪教學彈窗隱藏，先入庫備用**） |
| `VFX-02` | 睡眠 zzz 與互動短線 | 24×24 | `assets/scene/adoption-icons/vfx_02_sleep_zzz.png` | 貓屋與暖暖育兒房 | 房內貓咪打瞌睡時漂浮的 zzz 與互動微裝飾（✅ 已入庫｜`P-05`） |

### 3.5 動態特效與微互動（VFX & Micro-interactions）

- **選中聚光燈與地板光圈（`VFX-01`）：** 貓屋與暖暖育兒房中被點擊的貓咪由上方灑下**暖金頒獎聚光燈漸層光束（Spotlight Beam）**、微放大（`1.12x`）置頂、腳下顯示加粗柔粉發光呼吸橢圓環；其餘未選中貓咪維持 `opacity: 1` 不透明（僅以聚光燈＋微放大＋粉紅光圈＋頭頂愛心標示選中，避免淺色貓透出背景；前端實作）。
- **睡眠 zzz 與互動線條（`VFX-02`）：** 房內貓咪打瞌睡時漂浮的 zzz、玩毛球或被舔毛時的動態小短線（使用 `assets/scene/adoption-icons/vfx_02_sleep_zzz.png` 搭配前端浮動動畫）。
- **誕生過場動畫（`VFX-03`）：** 點擊「迎接新生命 🐾」後 1～1.5 秒的暖光／手繪小腳印轉場，平滑帶入暖暖育兒房，營造迎接生命的儀式感（前端實作）。
- **彩蛋慶祝粒子（`VFX-04`）：** 觸發 2% 公三花／公玳瑁彩蛋時，於該小貓周圍散開金色手繪星星與小愛心粒子（前端實作）。
- **寶寶預覽柔霧／微馬賽克濾鏡（`VFX-05`）：** 於前端即時對「拾起你我緣分」前 3 格代表花色頭像套用柔霧毛玻璃（Soft Blur）或低對比微馬賽克，並覆蓋淡奶油紙紋與微弱星光；後 2 格虛線框搭配微弱呼吸光暈，更換爸媽時色塊隨機率平滑過渡（前端實作）。

---

## 四、畫面示意圖參考（UI Reference）

> 為避免大型二進位圖片膨脹規格文件，本節直接連結已歸檔於 `docs/art-references/` 之視覺基準圖。

### 示意圖 1：拾起你我緣分（配對中控台方案 B v2 基準）

呈現預設推薦父母卡片、三段式機率條與 5 格（3 實框柔霧＋2 虛線問號）花色預覽圓框之版面配置（含「拾起你我緣分」、「迎接新生命 🐾」；註：圖面底部之「怎麼挑爸媽？」連結於本輪依 PO 2026-12-13 裁定暫時隱藏）。

- 參考圖路徑：`docs/art-references/01_adoption_select_parents_v2.png`

### 示意圖 2：爸爸貓屋／媽媽貓屋（挑選父母場景）

呈現房內活動貓咪、上方品種切換選單、左右切換房間箭頭與底部圓形頭像抽屜資訊卡。

- 參考圖路徑：`docs/art-references/05_father_room_v1.png`

### 示意圖 3：暖暖育兒房（迎接一胎小貓）

呈現同胎 3～5 隻小貓誕生、背景父母陪伴動態、小貓特徵檢視與重抽／領養操作區。

- 參考圖路徑：`docs/art-references/06_litter_room_v1.png`

---

## 五、本次產圖 Prompt 清冊（對齊 `PHASE-B-ART-PROMPTS-CATALOG.md` 規範）

**規格對齊：** 本章比照 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`（含 `#215`、`#165`、`#127` 產圖鐵律）整理 `SPEC-ADOPT-01` 領養繁育流程所需 AI 產圖項目與英文 Prompt。  
**免產圖項目說明：** `CAT-01`～`CAT-03` 複用全專案 7 層 2D 貓咪渲染器（Batch 01–06 資產）；`UI-01`～`UI-08` 卡片／按鈕／膠囊／機率條／頭像實虛線框及 `VFX-01`（光圈）、`VFX-03`（過場）、`VFX-04`（彩蛋粒子）、`VFX-05`（柔霧／微馬賽克濾鏡）由前端 CSS/SVG/Canvas 實作，均不額外消耗生圖額度。

### 5.1 產圖共通鐵律

1. **背景色規範（嚴禁寫 `transparent background` 或棋盤格）：**
   - **純空房／配對中控台背景（`BG-01`～`BG-04`）：** `768 × 1376 px` 8-bit RGB PNG（9:16 滿版，無透明通道），嚴禁出現任何貓咪、動物、UI 文字、按鈕或手機外框。
   - **手繪小 Icon 與微互動貼紙（`P-05` / `P-06`）：** 採純綠幕 `#00FF00` 單色無陰影背景，以利批次去背切割為 `512 × 512` 透明 RGBA PNG。
2. **固定畫風錨點（`docs/art-references/`）：**
   - `4A.png`（色鉛筆／乾粉彩繪本筆觸、暖深棕 `#3A281E` 線稿、午後暖光基準）
   - `05_father_room_v1.png`、`06_litter_room_v1.png`、`01_adoption_select_parents_v2.png`（構圖與配色基準）
3. **防鎖額度節奏：** 嚴格單張生成、每 10 分鐘最多 1 張、絕不並行。

### 5.2 產圖總覽清冊（進度：7/7 ✅ 全部完成並入庫）

| 編號 | 對應 Spec 項目 | 目標檔名／入庫路徑 | 規格 | 狀態／來源 |
| :--- | :--- | :--- | :--- | :--- |
| `P-01` | `BG-01` 配對中控台底紋 | `assets/scene/backgrounds/room_bg__breeding_hub.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-08`／`#231`） |
| `P-02` | `BG-02` 爸爸貓屋 | `assets/scene/backgrounds/room_bg__father_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-03` | `BG-03` 媽媽貓屋 | `assets/scene/backgrounds/room_bg__mother_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-04` | `BG-04` 暖暖育兒房背景 | `assets/scene/backgrounds/room_bg__litter_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-05` | `ICO-06`～`ICO-12`＋`VFX-02`（8 顆） | `assets/scene/adoption-icons/`（8 張獨立 PNG） | `512×512` 8-bit RGBA | ✅ 已入庫（`batch-08`／`#231`） |
| `P-06` | `ICO-01`～`ICO-05`（6 顆導覽與性別徽章） | `assets/scene/adoption-icons/`（6 張獨立 PNG） | `512×512` 8-bit RGBA | ✅ 已入庫（`batch-08`／`#231`） |
| `P-07` | 方案 B 中控台基準圖 | `docs/art-references/01_adoption_select_parents_v2.png` | 9:19.5 UI 視覺基準 | ✅ 已入庫（`#231`） |

### 5.3 場景與背景純底圖（`P-01`～`P-04`）

#### `P-01`｜`BG-01` 拾起你我緣分暖奶油底紋（`room_bg__breeding_hub.png`｜`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/room_bg__breeding_hub.png`（`768 × 1376` 8-bit RGB PNG）
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__breeding_hub.png`
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile app background illustration (9:16 aspect ratio) for the cozy virtual pet cat app's breeding hub screen, matching the exact warm hand-drawn colored-pencil and dry-pastel picture-book texture of the uploaded reference images (01_adoption_select_parents_v1.png and 4A.png).

CRITICAL REMOVAL RULES (CLEAN PAPER BACKDROP ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals.
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO cards, ZERO probability bars, ZERO circles, ZERO buttons, ZERO icons, ZERO arrows, and ZERO borders.
- Full-bleed background texture ONLY: NO smartphone frame, NO desk, NO hands.

VISUAL DESIGN:
- Warm soft cream watercolor-paper background (#FBF4EA) with subtle organic fine paper grain and very gentle sunlit warmth glowing softly from the upper corners.
- Very sparse, delicate, low-contrast hand-drawn colored-pencil corner doodles along the outer margins ONLY (keeping the entire central 85% area completely clean and uncluttered for app UI cards and buttons): two tiny soft pastel-pink cat paw prints (#E8A6A0) near the mid-right and lower-left edges, and a few tiny hand-drawn butter-yellow four-pointed sparkle stars near the lower-right edge, outlined gently in warm dark brown (#3A281E) at low visual weight.
```

#### `P-02`｜`BG-02` 爸爸貓屋純背景（`room_bg__father_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__father_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__father_room.png`
- **參考圖：** `docs/art-references/05_father_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (05_father_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room (leave the window cushion, the cardboard box, the cat tree, and the round rug completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO left/right navigation arrows, ZERO bottom avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 05_father_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy honey and warm wooden tones, soft afternoon sunlight streaming in, subtle floating dust sparkles.
- Left side: a tall wooden window with soft cream-colored tied-back curtains, warm sunlit garden foliage softly visible outside, and a cozy built-in window seat with a light cream tufted cushion and soft pastel coral/butter-yellow throw pillows.
- Lower-left corner: an open brown cardboard box sitting empty on the floor, plus a small feather-wand toy lying nearby.
- Center: warm honey-toned wooden plank floor with a large soft round butter-yellow fluffy rug in the center, and a small yarn ball + pom-pom toy resting near the right edge of the rug.
- Right side: a tall multi-tier wooden and sisal-rope cat tree with cozy platforms, an empty cubby house, and a hanging fuzzy ball toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

#### `P-03`｜`BG-03` 媽媽貓屋純背景（`room_bg__mother_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__mother_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__mother_room.png`
- **參考圖：** `docs/art-references/05_father_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, matching the exact same hand-drawn colored-pencil picture-book art style and slightly elevated front dollhouse perspective of the uploaded reference images (05_father_room_v1.png and 4A.png), designed as a gentle, cozy "mother cats' lounge room" companion to the father cats' room.

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room.
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO characters, ZERO top bar, ZERO arrows, ZERO buttons, ZERO avatar circles, ZERO info cards, ZERO pink glowing rings, ZERO hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (warm, gentle pastel-accented variation of the same cozy room structure):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), soft cream paper walls, warm light-oak wooden floor, gentle afternoon sunlight, subtle floating dust sparkles.
- Left side: a tall sunlit window with soft sheer cream-and-blush curtains, a small potted green plant on the sill, and a cozy window seat with a soft pastel pink-cream cushion and round floral/pastel throw pillows.
- Lower-left corner: a cozy round woven wicker basket lined with a soft sage-green folded blanket (empty, ready for a cat to nap in), plus a pastel feather toy nearby.
- Center: warm light wooden plank floor with a large soft round pastel blush-cream fluffy rug in the center, and a small pastel yarn ball resting near the edge.
- Right side: a cozy multi-tier rounded wooden and sisal-rope cat tree with soft plush platforms, an empty round nest bed on top, and a hanging pastel pom-pom toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

#### `P-04`｜`BG-04` 暖暖育兒房純背景（`room_bg__litter_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__litter_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__litter_room.png`
- **參考圖：** `docs/art-references/06_litter_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the nursery room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (06_litter_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO adult cats, ZERO kittens, and ZERO animals anywhere in the room (leave the fluffy round nest bed, the low cat perch, and the entire wooden floor completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO sparkles around text, ZERO bottom kitten avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 06_litter_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy paper walls, warm honey-toned wooden plank floor, soft afternoon sunlight streaming diagonally from the window, subtle floating dust sparkles.
- Upper-center/right wall: a sunlit wooden window with soft cream tied-back curtains and a potted green leafy plant in a terracotta pot resting on the windowsill.
- Left side: a large, plush, fluffy round cream-white cat nest bed sitting empty against the wall.
- Center-back along the wall: a pastel pink ceramic food bowl and a soft light-blue water bowl sitting neatly side by side.
- Right side: a low single-tier sisal-rope cat scratching post with a round wooden top perch (empty), next to a small low wooden cubby box with a small fabric toy mouse resting on top.
- Center/foreground wooden floor: clean open warm wooden plank floor with a small round yarn ball resting gently near the lower-right floor area, leaving ample uncluttered floor space for cats/kittens and bottom UI overlays.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

### 5.4 手繪小 Icon、徽章與微互動貼紙（`P-05`～`P-06`，純綠幕 `#00FF00`）

#### `P-05`｜`ICO-06`～`ICO-12`＋`VFX-02` 繪本特色徽章與特效 8 合 1（`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/cutouts/`（8 張獨立 `512×512` 透明 RGBA PNG）
- **Repo 路徑：** `assets/scene/adoption-icons/`（`ico_06_cat_paw.png`、`ico_07_double_heart.png`、`ico_08_sparkle_stars.png`、`ico_09_mystery_question.png`、`ico_10_easter_egg_crown.png`、`ico_11_random_dice.png`、`ico_12_guide_book.png`、`vfx_02_sleep_zzz.png`）
- **參考圖：** `docs/art-references/06_litter_room_v1.png`、`docs/art-references/4A.png`

#### `P-06`｜`ICO-01`～`ICO-05` 導覽與基礎徽章 6 合 1（`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/cutouts/`（6 張獨立 `512×512` 透明 RGBA PNG）
- **Repo 路徑：** `assets/scene/adoption-icons/`（`ico_01_back_arrow.png`、`ico_02_room_chevron_left.png`、`ico_03_breed_dropdown.png`、`ico_04a_gender_male.png`、`ico_04b_gender_female.png`、`ico_05_selected_check.png`）
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Create a 1024x1024 square 2D mobile game UI navigation icon sprite sheet arranged in a clean, evenly spaced 3-column by 2-row grid (6 isolated hand-drawn icons total, with generous empty green space between every icon so each can be cleanly cropped into individual sprites).

VISUAL STYLE & CHROMA-KEY RULES:
- Match the exact warm hand-drawn colored-pencil and dry-pastel picture-book style of the uploaded reference images: soft rounded warm dark-brown pencil outlines (#3A281E), subtle cream sticker outer rim, pastel coral-pink (#E8A6A0), soft sky-blue (#A9CBE3), blush pink (#F7C8C4), warm cream (#FBF4EA), and gentle colored-pencil shading.
- Background MUST be 100% flat, uniform, solid bright chroma-key green (#00FF00) everywhere behind and between the icons. NO grid lines, NO borders, NO boxes, NO text labels, NO drop shadows, NO green color spill on the icons, NO checkerboard.

EXACT 6 ICONS (left to right, top row then bottom row):
Row 1:
1. Back arrow (ICO-01): a chunky, friendly hand-drawn left-pointing arrow (←) in warm dark brown (#3A281E) with a subtle cream sticker outer rim.
2. Room switch chevron (ICO-02): a soft cream circular button (#FBF4EA) outlined in warm dark brown (#3A281E) with a hand-drawn left chevron (<) centered inside (can be mirrored for right).
3. Breed dropdown triangle (ICO-03): a small cute rounded downward-pointing triangle caret (▾) in warm dark brown (#3A281E) with a subtle cream sticker outer rim.

Row 2:
4. Male badge (ICO-04a): a soft pastel sky-blue circle (#A9CBE3) outlined in warm dark brown (#3A281E) with a hand-drawn male symbol (♂) centered inside.
5. Female badge (ICO-04b): a soft pastel blush-pink circle (#F7C8C4) outlined in warm dark brown (#3A281E) with a hand-drawn female symbol (♀) centered inside.
6. Selected checkmark badge (ICO-05): a warm pastel coral-pink circle (#E8A6A0) outlined in warm dark brown (#3A281E) with a crisp cream-white hand-drawn checkmark (✓) centered inside.
```

### 5.5 方案 B 視覺基準示意圖更新（`P-07`）

#### `P-07`｜`01_adoption_select_parents_v2.png` 拾起你我緣分方案 B 視覺基準圖（3 實框柔霧＋2 虛線問號）

- **Repo 路徑：** `docs/art-references/01_adoption_select_parents_v2.png`
- **用途：** 更新 `#127` 舊版 4 格鎖頭初稿，作為前端實作 `SPEC-ADOPT-01` 方案 B（5 格橫排：3 實線柔霧花色＋2 虛線問號槽）與定案 UI 名詞之視覺驗收基準（註：圖面底部之「怎麼挑爸媽？」連結於本輪依 PO 2026-12-13 裁定暫時隱藏）。
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Refine the uploaded mobile app UI screen (01_adoption_select_parents_v1.png) for the cozy virtual pet cat app 「拾暖伴伴」 into v2 (tall vertical smartphone screenshot, 9:19.5), keeping the exact same warm colored-pencil / dry-pastel picture-book visual style (#FBF4EA cream paper background, #3A281E warm dark-brown text and lines, #E8A6A0 pastel coral-pink primary button), top bar (「拾起你我緣分」 and 「今日 3/3 胎 🐾」), side-by-side parent cards (「♂ 爸爸 奶油加菲」 and 「♀ 媽媽 玳瑁加菲」), and the three-segment colored-pencil probability bar (「寶寶可能會長這樣」 with 「像爸爸色 0%」 「像媽媽色 26%」 「驚喜新色 74%」).

KEY LAYOUT UPDATE (replace the old 4 locked grey circles below the probability bar):
- Replace the 4 locked circles with ONE clean horizontal row of FIVE equal-sized round preview circles (matching the 5-avatar bottom rhythm of the cat rooms):
  - First 3 circles (left to right): solid warm cream-bordered circles displaying softly blurred / frosted-glass pastel cat-face color silhouettes (cream-orange, tortoiseshell brown-orange, and warm cream) so players can vaguely sense the top 3 likely coat colors without revealing crisp facial details.
  - Last 2 circles (4th and 5th): soft light-brown DASHED-outline empty cream circles, each with a gentle hand-drawn question mark (?) and tiny butter-yellow sparkles inside, visually communicating that each litter guarantees 3 kittens with a chance for a 4th or 5th surprise kitten.
- Keep the bottom pastel coral-pink primary button 「迎接新生命 🐾」 and the text link 「怎麼挑爸媽？」 clean and unchanged.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```
