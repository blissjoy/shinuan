# 商店（分類主入口）× 商家小舖（拾暖小舖）× 背包免費糧水銜接規格書（`SPEC-SHOP-01`）

- **任務 ID：** `SHINUAN-SHOP-01`（GitHub Issue `#437`）
- **規格版本：** `v1.0`（2027-01-02，Gemini 小輕起草，依 PO 拍板決策 `D-437-01`～`D-437-05` 定稿）
- **唯一正式規格依據：** [Master PRD v2.1.45](../PRD/AI_虛擬桌寵專案規格與需求書%20(Master%20PRD).md)（§2.1～§2.3、§8.C.2～§8.C.3、§8.D）
- **關聯設定與設計依據：**
  - [food-catalog.v1.json](../../content/products/food-catalog.v1.json)（商品目錄與 7 級效果白名單）
  - [ui-tokens.v1.json](../../content/ui/ui-tokens.v1.json)（介面色票、字級、圓角與對比度唯一正本）
  - [PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md)（§2.3 商店與詳情抽屜基礎定位）
- **基準 Commit：** `dc9f52b`（`origin/master`，Master PRD v2.1.45）

---

## 1. 產品目標與合規紅線

### 1.1 核心架構：產品分類為主入口 × 蝦皮式商家小舖為第二層
為同時滿足「玩家照護貓咪的直覺購物動線」與「未來合作品牌商進駐、達成無反感原生置入行銷」兩大目標，拾暖商店採以下兩層結構：
1. **第一層（玩家視角）：** 商店大廳以**產品分類**為主要入口，對齊台灣貓咪專門電商（參考 `happypet.com.tw`）納入 **8 大基礎分類**（加上 `全部` 共 9 頁籤：`全部 / 飼料主食 / 罐頭餐包 / 零食肉泥 / 飲水餐具 / 貓砂如廁 / 營養保健 / 玩具抓板 / 居家清潔`），零廣告壓迫感。
2. **第二層（商家視角）：** 每個上架商品均歸屬於一間商家小舖，於商品卡與詳情頁清楚標示商家店名；玩家點擊店名即可進入該商家的專屬小舖頁（`StorefrontScreen`），瀏覽全系列商品、品牌理念與專屬優惠碼。

### 1.2 第一批架構範圍（PO 決策 `D-437-02`、`D-437-03`）
- 官方自營店名定為 **「拾暖小舖」**（`partnerId: "shinuan_official"`）。
- 第一批先上架 [food-catalog.v1.json](../../content/products/food-catalog.v1.json) 既有 **2 款免費基本商品**（`free_basic_kibble` 基礎日常乾糧、`free_fresh_water` 過濾飲用水）作為完整商店與背包架構骨架；未來外部品牌上架時，只需新增商家與商品資料即可自動呈現，**無須修改畫面結構**。
- 同步實作 **背包抽屜（`BackpackDrawer`）** 免費糧水餵食銜接，打通「商店瀏覽 → 詳情探索 → 前往背包餵食 → 小窩回饋」閉環。

### 1.3 不可逾越的規格紅線（Master PRD v2.1.45 §2.1、§8.C.2）
1. **免費照護保障：** `productType === "free"` 為**無限供應**，直接透過 `FeedPet`／`DrinkWater` 使用，**不須購買亦不扣減 `inventory` 庫存**。
2. **品牌公平原則：** 不更動 `food-catalog.v1.json` 既有 7 級商品定價與效果區間；品牌合作商品不得因贊助關係取得額外數值加成。
3. **資訊透明原則：** 凡 `dataType === "mock"` 之商品，於商品卡與詳情頁**強制顯示「模擬資料」標籤**；凡 `productType === "sponsored"` 之商品，清楚標示「品牌合作」。
4. **自然探索不干擾：** 不彈出蓋版廣告或強制領獎彈窗；O2O 導購區塊僅於合作品牌詳情頁／小舖頁底部以低干擾卡片呈現。
5. **Game Core 純淨度：** 介面文案、商家視覺欄位與 UI 篩選狀態一律放於共享會話／介面層（如 `@shinuan/pet-session` 與各端 `apps/`），**嚴禁污染 `packages/game-core`**。

---

## 2. 資料契約設計

### 2.1 新增商家店鋪設定檔：`content/products/partner-stores.v1.json`

```json
{
  "schemaVersion": 1,
  "defaultOfficialPartnerId": "shinuan_official",
  "stores": [
    {
      "partnerId": "shinuan_official",
      "storeName": "拾暖小舖",
      "storeType": "official",
      "logoAssetId": "SHOP-01",
      "bannerAssetId": "SHOP-02",
      "tagline": "陪伴每一隻毛孩的安心日常基礎糧水",
      "storePromoCode": null,
      "storeExternalUrl": null,
      "status": "active"
    }
  ]
}
```

#### 欄位與對應規則
| 欄位 | 型別 | 驗證規則與用途 |
| :--- | :--- | :--- |
| `partnerId` | `string` | 唯一識別碼（非空小寫英數與底線）；與商品 `externalSource.partnerId` 關聯。 |
| `storeName` | `string` | 商家顯示店名，長度 `2～14` 字。 |
| `storeType` | `"official" \| "partner"` | `official` 顯示「官方自營」徽章；`partner` 顯示「合作品牌」徽章。 |
| `logoAssetId` | `string \| null` | 對應商店美術資產 ID（缺圖時顯示暖色貓掌字首圓形佔位）。 |
| `bannerAssetId` | `string \| null` | 對應小舖橫幅資產 ID（缺圖時顯示 `color.bg.sheet` 漸層暖色底）。 |
| `tagline` | `string` | 店鋪簡介，限 2 行（`<= 36` 字）。 |
| `storePromoCode` | `string \| null` | 全店專屬折扣碼；官方自營為 `null`。 |
| `storeExternalUrl` | `string \| null` | 外部賣場連結（僅允許 `https://`）；官方自營為 `null`。 |
| `status` | `"active" \| "hidden"` | `hidden` 時不顯示於「逛逛進駐小舖」列。 |

- **回退對應規則：** 當商品之 `externalSource.partnerId === null` 時，UI 與 ViewModel 一律自動對應至 `defaultOfficialPartnerId`（即 `"shinuan_official"`「拾暖小舖」）。

### 2.2 第一批上架可見商品範圍
- **商店貨架顯示條件：**
  1. 商品 `gameBalance.status === "active"`。
  2. **第一批架構模式（`SHINUAN-SHOP-01` 預設）：** 透過統一的目錄過濾設定（`visibleProductTypes: ["free"]`）僅上架免費基本商品（`free_basic_kibble`、`free_fresh_water`）；不刪除 `food-catalog.v1.json` 既有其他 6 筆模擬商品資料，以確保既有 Phase A／經濟單元測試 100% 通過不破壞。
  3. 未來 Phase D 正式開啟付費與品牌商品時，只需調整可見過濾條件為 `["free", "regular", "sponsored"]` 並補上對應 `partnerId`，即可無縫展開。
- **軟下架相容（PRD §8.C.2）：** `status === "discontinued"` 商品不出現於商店與小舖列表，但若玩家 `inventory[itemId] > 0`，於背包中仍可正常顯示並餵食至用完。

---

## 3. 四大介面與互動規格（`390×844` 基準）

所有色彩、字級、圓角、陰影與對比度一律引用 [ui-tokens.v1.json](../../content/ui/ui-tokens.v1.json)：
- 頁面底色：`color.bg.paper (#FDF6E6)`
- 卡片底色：`color.bg.card (#FEF7EF)`、`radius.card (24px)`、`stroke.outline (2px #3A281E)`、`shadow.soft`
- 底部抽屜：`color.bg.sheet (#FFF4E2)`、`radius.sheet (28px)`
- 主按鈕：`color.accent.coral (#EFA091)`＋`color.text.primary (#3A281E)`（`size.button.primary: 56px`）
- 標籤色票：`免費`／`官方自營` 使用 `chip.sage (#BFCEAD)`；`模擬資料`／`品牌合作` 使用 `chip.butter (#FEE48B)`；文字一律 `color.text.primary (#3A281E)`（符合 WCAG AA ≥ 4.5:1）。

### 3.1 `ShopScreen` 商店大廳（分類主入口）

```text
+---------------------------------------+
| ← 拾暖商店              🪙 200 積分   |
| ------------------------------------- |
| 📖 今日成分探索：0 / 3 款（每款 +10）  |
| ------------------------------------- |
| [全部] [飼料主食] [罐頭餐包] [零食肉泥] [飲水餐具] → |
| （橫向可滑動：貓砂如廁 / 營養保健 / 玩具抓板 / 居家清潔） |
| ------------------------------------- |
| 🏪 逛逛進駐小舖                       |
|  +---------------+  +---------------+ |
|  | 🐾 拾暖小舖    |  | ✨ 品牌籌備中  | |
|  +---------------+  +---------------+ |
| ------------------------------------- |
| 【商品貨架】（2 欄卡片網格）           |
|  +----------------+ +----------------+ |
|  | [免費] [模擬]  | | [免費] [模擬]  | |
|  |   (商品暖色圖) | |   (商品暖色圖) | |
|  | 基礎日常乾糧   | | 過濾飲用水     | |
|  | 🏠 拾暖小舖    | | 🏠 拾暖小舖    | |
|  | 🐟+25 💧-2 😊+2| | 💧+32 😊+2    | |
|  |   [免費無限]   | |   [免費無限]   | |
|  +----------------+ +----------------+ |
+---------------------------------------+
```

- **分類頁籤順序（對齊台灣貓奴選物 8 大基礎分類，可橫向滑動）：**
  1. `all`（全部）
  2. `kibble`（飼料主食）— 初期上架：`free_basic_kibble`
  3. `wet_food`（罐頭餐包）— 初期空分類籌備中
  4. `treat`（零食肉泥）— 初期空分類籌備中
  5. `water`（飲水餐具）— 初期上架：`free_fresh_water`
  6. `litter`（貓砂如廁）— 初期空分類籌備中
  7. `health`（營養保健）— 初期空分類籌備中
  8. `toy`（玩具抓板）— 初期空分類籌備中
  9. `home_care`（居家清潔）— 初期空分類籌備中
  預設選中 `all`。
- **空分類狀態：** 選取無上架商品的分類（初期為 `罐頭餐包`、`零食肉泥`、`貓砂如廁`、`營養保健`、`玩具抓板`、`居家清潔`）時，於貨架區置中顯示 `SHOP-05` 插圖（無圖時顯示暖色圖示佔位）與文案：「主廚還在挑選安心好物，敬請期待～」。
- **進駐小舖橫向列：** 列出 `status === "active"` 的商家小卡（初期為「拾暖小舖」），點擊進入 `StorefrontScreen`；後方附 1 張停用態預告卡「品牌籌備中」（`disabled`）。
- **商品卡點擊：** 點擊卡片任一處開啟 `ProductDetailModal`（若點擊商家店名小按鈕，亦可直接進入 `StorefrontScreen`）。

### 3.2 `ProductDetailModal` 商品詳情抽屜（兩區塊嚴格分離）
- **關閉方式：** 點擊右上角 `✕`、點擊抽屜外遮罩或按系統返回鍵即可關閉（對齊 Master PRD v2.1.45 §8.D 點外面即關閉規範）。
- **商家名片條：** 顯示商家 Logo＋店名（`拾暖小舖`）＋「進店逛逛 →」按鈕；點擊關閉抽屜並導向對應 `StorefrontScreen`。
- **區塊 A｜真實商品與營養資訊（3 秒探索結構）：**
  - 粗蛋白（`crudeProteinPercent`）、粗脂肪（`crudeFatPercent`）、水分（`moisturePercent`）橫向比例條。
  - 主要原料（`ingredients`）、資料來源（`sourceName`）、審查／核實日期（`dataVerifiedAt ?? lastReviewedAt`）、免責聲明（`disclaimer`）。
  - 探索計時預留：保留 `>= 3 秒` 探索狀態標記介面（本階段尚未接線扣分／發分者標示為展示態，Phase D 接通 `InspectProduct`）。
- **區塊 B｜遊戲回復效果與操作：**
  - 顯示飽食／水分／心情回復值（對應 `color.status.satiety / hydration / mood` 色點）。
  - **O2O 導購預留卡位：** 僅在 `productType === "sponsored"` 且 `promoCode` 或 `purchaseUrl` 非空時展開，提供「一鍵複製折扣碼」與「前往賣場（外開前輕提示）」；`free`／`regular` 商品不顯示此區。
  - **底部主按鈕：**
    - `productType === "free"`：**「免費無限供應 · 前往背包餵食」** → 關閉商店並切回小窩開啟 `BackpackDrawer`，同時帶入 `highlightItemId = item.itemId`。
    - `productType !== "free"`：**「花費 X 積分放入背包」**（本階段若未接線 Phase D 經濟結算，採停用提示態）。

### 3.3 `StorefrontScreen` 商家專屬小舖頁（蝦皮賣場模式）
- **頂部列：** 「← 回商店」返回上一頁（`ShopScreen`）。
- **店招區塊：** 16:7 暖色橫幅（`SHOP-02`）＋ 圓形 Logo（`SHOP-01`）＋ 店名（「拾暖小舖」）＋ 身分徽章（「官方自營」或「合作品牌」）＋ 2 行 `tagline`。
- **全店導購預留位：** 僅於 `storePromoCode` 或 `storeExternalUrl` 非空時顯示；「拾暖小舖」不顯示。
- **店內商品區：** 動態產生該商家實際擁有上架商品的分類 Tabs（拾暖小舖初期為 `全部 / 飼料主食 / 飲水餐具`）＋ 複用與 `ShopScreen` 完全相同的 2 欄商品卡元件。

### 3.4 `BackpackDrawer` 貓咪背包抽屜（與商店的餵食閉環）
- **開啟入口：**
  1. 小窩工具列點擊「🎒 背包」開啟。
  2. 從 `ProductDetailModal` 點擊「免費無限供應 · 前往背包餵食」時自動開啟，並對 `highlightItemId` 卡片套用 `1.5 秒` 暖色高亮外框（`color.accent.coral`）。
- **頂部列：** 標題「貓咪背包」＋ 右側「🛒 逛商店」按鈕（點擊關閉抽屜並開啟 `ShopScreen`）＋ 關閉 `✕`。
- **分類頁籤：** 採**動態有物分類**——僅顯示 `全部` 與「玩家目前擁有免費品或已購庫存的分類」（初期為 `全部 / 飼料主食 / 飲水餐具`），避免玩家在背包點到空白分類。
- **區塊 1｜基礎免費糧水（無限供應，固定置頂）：**
  - 顯示 `free_basic_kibble`（「餵食貓咪」按鈕）與 `free_fresh_water`（「給牠喝水」按鈕），皆標示 `♾️ 無限供應` 與 `🏠 拾暖小舖`。
  - 點擊「餵食貓咪」／「給牠喝水」：
    - 收起 `BackpackDrawer`，銜接既有小窩餵食／倒水流程（與現有貓碗照護邏輯共用，不另造第二套規則、不扣減 `inventory`）。
- **區塊 2｜已購買的好料（庫存）：**
  - 列出 `inventory[itemId] > 0` 的付費／品牌商品（含軟下架但仍有庫存者），顯示剩餘數量 `×N`。
  - 當目前無任何已購庫存時，顯示 `SHOP-06` 插圖（或佔位）＋ 文案「還沒買過其他好料喔～」＋「去拾暖商店逛逛看 →」導流按鈕。

---

## 4. 共享架構與雙端實作邊界

1. **共享邏輯放 `@shinuan/pet-session`（純 TypeScript，零 UI 框架依賴）：**
   - 載入並驗證 `partner-stores.v1.json`，提供 `resolvePartnerStore(item, stores)`、`filterShopItems(items, { category, partnerId, visibleProductTypes })`、`buildShopViewModel(...)`、`buildStorefrontViewModel(...)`、`buildBackpackViewModel(...)`。
2. **呈現層對接：**
   - Web（`apps/web-vertical-slice`）與 Android（`apps/android-vertical-slice`）共用 `@shinuan/pet-session` 輸出之 ViewModel、文案常數與分類順序，維持雙端行為一致。
   - 小窩工具列新增「🛒 商店」與「🎒 背包」入口時，須保留既有貓碗、貓砂盆、逗貓棒、貓咪日記與放養按鈕，不得破壞既有測試與無障礙標籤。

---

## 5. 美術素材清單（`SHOP-01`～`SHOP-14`）

風格對齊拾暖既有 **2D 手繪溫馨繪本風**（`#3A281E` 均勻深棕線稿、柔和暖奶油光影）。全套 14 張已依 `SHINUAN-SHOP-01` PO 決策 `D-437-09` 完成 `#423` 商業化資產入庫與登錄（歸檔至 `assets/scene/shop/`，並納入 `assets/scene/manifest.json` 與 `assets/registry/scene.registry.json`）。

| 資產 ID | 名稱 | 對應槽位 | 建議尺寸 | 入庫路徑 |
| :--- | :--- | :--- | :--- | :--- |
| `SHOP-01` | 拾暖小舖 Logo | 進駐小舖卡、詳情商家條、小舖頁頭像 | `512×512`（1:1） | `assets/scene/shop/shop_store_shinuan_logo.png` |
| `SHOP-02` | 拾暖小舖橫幅 | `StorefrontScreen` 頂部店招 | `1200×525`（16:7） | `assets/scene/shop/shop_store_shinuan_banner.png` |
| `SHOP-03` | 基礎日常乾糧商品圖 | `free_basic_kibble`（商店／詳情／背包共用） | `512×512`（1:1 透明底） | `assets/scene/shop/shop_item_free_kibble.png` |
| `SHOP-04` | 過濾飲用水商品圖 | `free_fresh_water`（商店／詳情／背包共用） | `512×512`（1:1 透明底） | `assets/scene/shop/shop_item_free_water.png` |
| `SHOP-05` | 空貨架籌備中插圖 | 商店空分類狀態（主食罐／零食） | `512×512`（1:1 透明底） | `assets/scene/shop/shop_empty_shelf.png` |
| `SHOP-06` | 背包空白庫存插圖 | 背包未購好料空狀態導流圖 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_empty_backpack.png` |
| `SHOP-07` | 小窩工具列「商店」圖示 | 小窩工具列「商店」入口按鈕 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_toolbar_shop.png` |
| `SHOP-08` | 小窩工具列「背包」圖示 | 小窩工具列「背包」入口按鈕 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_toolbar_backpack.png` |
| `SHOP-09` | 拾暖積分小金幣圖示 | 商店頂部積分膠囊、商品價格膠囊 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_ico_coin.png` |
| `SHOP-10` | 成分探索小本子圖示 | 商店成分探索進度列 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_ico_explore_book.png` |
| `SHOP-11` | 分類「全部」選物小籃子圖示 | 商店「全部」分類頁籤 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_ico_cat_all.png` |
| `SHOP-12` | 分類「零食肉泥」小魚乾圖示 | 商店「零食肉泥」分類頁籤 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_ico_cat_treat.png` |
| `SHOP-13` | 「合作品牌籌備中」小舖預告圖示 | 商店「逛逛進駐小舖」籌備預告卡 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_store_coming_soon.png` |
| `SHOP-14` | 「免費無限」暖心徽章圖示 | 背包免費糧水供應標題徽章 | `512×512`（1:1 透明底） | `assets/scene/shop/shop_ico_free_heart.png` |

---

## 6. 商家上架與審核流程（兩階段演進，對齊 Discussion #439）

核心原則：**讓商家像在蝦皮上架一樣好填，但遊戲平衡數值與上下架審核永遠由拾暖官方把關**（嚴守 Master PRD v2.1.45 §2.1、§2.2、§8.C.2 三區塊 Schema：`externalSource`、`vendorInfo`、`gameBalance`）。

### 6.1 商家上架 4 步驟標準流程
1. **步驟 1｜開通品牌小舖（`PartnerStore`，填一次即可）：**
   - 商家提供店名（2～14 字）、圓形 Logo、橫幅 Banner（或套用拾暖暖色公版底圖）、2 行品牌理念、全店官網／賣場連結與全店專屬折扣碼；拾暖核發唯一 `partnerId`。
2. **步驟 2｜提交商品資料（僅維護 `externalSource` 與 `vendorInfo`）：**
   - 必填：廠商貨號（`externalSkuId`，供日後冪等更新避免重複建檔）、商品名稱、歸屬 8 大基礎分類之一、商品圖、真實原料與營養分析（粗蛋白／粗脂肪／水分等）、官方資料來源網址。
   - 選填：單品專屬折扣碼、外部導購連結（限 `https://`）、免責聲明。
   - **權限防火牆：** 商家無權填寫或覆寫任何遊戲回復數值與積分定價。
3. **步驟 3｜拾暖審核與官方配平（鎖定 `gameBalance`）：**
   - 新提交商品預設狀態為 `pending_review`（玩家商店隱藏）。
   - 拾暖審查圖文潔淨度與成分真實性，並依 Master PRD §8.C.2 **七級定價級距上限表**配置合法積分價與回復數值（一般品與品牌合作商品適用同一張表，嚴禁以贊助費換取數值加成）。
   - 核准後狀態切換為 `active`，即自動同步呈現於「商店對應分類貨架」與「該商家專屬小舖頁」。
4. **步驟 4｜更新、軟下架與去識別化成效回報：**
   - **更新：** 以同一個 `externalSkuId` 送審更新 `vendorInfo`（如換季包裝圖、檔期折扣碼）。
   - **軟下架（`discontinued`）：** 合約到期或停產時隱藏不再販售，但玩家背包既有庫存仍可正常餵食至用完。
   - **去識別化成效指標：** 彙總提供商品曝光數、詳情頁停留 ≥3 秒有效探索數、進店逛逛次數、折扣碼複製／外連點擊數，支撐櫃位贊助費（CPA）與導購分潤（CPS）。

### 6.2 商家上架工具兩階段演進
| 階段 | 商家提交方式 | 拾暖審核與發佈方式 | 目的 |
| :--- | :--- | :--- | :--- |
| **階段 1：輕量起步（初期 1～20 家商家）** | 填寫拾暖標準 **CSV／Excel 範本或表單**＋圖片連結 | 檢核腳本驗證格式 → 人工核定 `gameBalance` → 經 Remote Config / CDN 靜態 JSON 發佈 | 免先建龐大商家後台與帳號系統，最快驗證首批真實合作商家 |
| **階段 2：規模化自助（商家成長後）** | 登入「**拾暖商家後台網頁**」自助維護，或串接 **第三方 API（`partner_api`）** 同步 | 後台「待審核清單（`pending_review`）」一鍵核准上架並自動出成效報表 | 支援數百件商品與檔期活動自助維運 |

---

## 7. 驗收條件（Acceptance Criteria）

- **AC-01（8 大分類主入口）：** 開啟 `ShopScreen` 預設顯示 `全部` 分類，列出 `基礎日常乾糧` 與 `過濾飲用水`；橫向分類列具備 8 大基礎分類（`飼料主食 / 罐頭餐包 / 零食肉泥 / 飲水餐具 / 貓砂如廁 / 營養保健 / 玩具抓板 / 居家清潔`）；切換 `飼料主食` 僅顯示乾糧、切換 `飲水餐具` 僅顯示水、切換其餘 6 個空分類皆顯示 `SHOP-05` 溫馨空狀態。
- **AC-02（拾暖小舖與店名對應）：** 商品 `partnerId === null` 自動對應「拾暖小舖」；從大廳小舖列與詳情頁商家條皆可進入 `StorefrontScreen`，正確顯示店名、簡介與該店 2 款免費商品，且可返回商店。
- **AC-03（詳情兩區塊分離與標籤透明）：** `ProductDetailModal` 清楚分離「真實商品與營養資訊」與「遊戲回復效果」，`mock` 商品強制顯示「模擬資料」標籤，免費品不顯示 O2O 導購區塊。
- **AC-04（商店 ⇄ 背包閉環與免費無限規則）：** 從免費商品詳情點「前往背包餵食」會開啟 `BackpackDrawer` 並高亮該品項；點擊「餵食貓咪」／「給牠喝水」觸發餵食回饋且不扣減 `inventory` 庫存；從背包點「逛商店」可開啟 `ShopScreen`。
- **AC-05（未來商家擴充零改 UI）：** 單元測試驗證：在 mock 資料中加入一筆外部商家 `PartnerStore` 與 `sponsored` 商品時，無須改動 UI 元件即可於對應分類、商品卡「品牌合作」標籤、詳情 O2O 導購區與該商家專屬小舖正確渲染。
- **AC-06（守門與既有回歸）：** `scripts/check-shinuan-integrity.mjs` 退出碼為 0，既有 `game-core`、`pet-session`、Web 與 Android 測試全數維持通過。
