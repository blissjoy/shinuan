<a id="top"></a>

# SHINUAN-S1-05 技術設計文件（Design Spec）：各品種預設父母「色碼」與隱性基因設計（U-7a）

> **署名：** Dev 交付摘要｜Claude Code（developer 子代理）｜模型 claude-sonnet-5-5｜2026-12-11 16:52（台北時間）
> 依 #199 architect 草案 R4（PO 2026-12-11 核准）整理。

> **導覽與追溯：** [← 回到規格入口](../README.md#entry-spec-01) ｜ [所屬規格 SPEC-01](./SPEC.md) ｜ [Phase A 規格地圖](../PHASE-A-SPEC-MAP.md#spec-01) ｜ [S1-04 預設父母與一胎 3～5 隻設計](./S1-04-preset-parents-litter-design.md) ｜ [Master PRD v2.1.33](../../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) ｜ [GitHub Issue #199](https://github.com/blissjoy/shinuan/issues/199)

> **狀態：APPROVED（PO 2026-12-11 核准，#199；2026-12-13 Issue #224、#228 同步落地現況與歷史規則標註）**
> 本文件對應 `Master PRD v2.1.33`（§3.1、§8.A.2～§8.A.5），補充 `docs/specs/SPEC-01-contracts-config-genetics/S1-04-preset-parents-litter-design.md` 的資料內容層設計；不修改 PRD，不新增或修改任何基因機率、Trait Pool、相容規則、PRNG 規則或驗收預期值。

- **GitHub Issue：** #199（U-7a 各品種父母色碼與隱性基因設計）；實作屬後續 #200（U-7b）。
- **基準 SHA：** `5a7bfb140b0b02a6eea1d26a6bd7546efaaed944`（`master`）。
- **範圍：** 設計文件。本文件不修改 `content/genetics/preset-parents.v1.json` 與程式碼，也不修改任何基因機率、Trait Pool、相容規則；所有機率都是依現行規則推導，並逐條附出處。
- **PO 裁定：** 設計依 PO 2026-12-11 裁定 D4～D19（見第 7 節「已裁定事項」）。
- **推導驗證狀態：** 本文件的代表性子代機率為依現行規則的人工表現型推導，**未以程式執行驗證**；未能推導者標「未驗證」。

---

## 1. 現況盤點

### 1.1 父母池的硬性限制（現行規則）

| # | 限制 | 出處 |
| --- | --- | --- |
| H1 | `parentId` 全表唯一且非空 | PRD §8.A.5 第 1 點（PRD:462）；`packages/config-loader/src/validators/preset-parents.ts:230-242` |
| H2 | `breedId` 為 6 品種之一；6 品種各至少 1 公 1 母 | PRD:462；`preset-parents.ts:244`、`:251-268` |
| H3 | 公貓不得是 `calico`／`tortoiseshell` 外觀 | PRD:463；`preset-parents.ts:74`、`:166-172` |
| H4 | 公貓 `orange` 只能 1 個等位基因（XY），母貓 2 個（XX）；不可設 XXY 公貓 | `preset-parents.ts:113-121`；S1-04 §2.1（S1-04:62-63） |
| H5 | 7 層外觀不得含 4 項稀有突變 | PRD:464；`preset-parents.ts:157-165` |
| H6 | 7 層外觀不得觸發相容規則 1～3 | PRD:464、PRD §8.A.3（PRD:428-430）；`content/genetics/appearance-compatibility.v1.json:4-36`；`preset-parents.ts:174-183` |
| H7 | 基因型各座位等位基因合法、`irisPigment` 只能 0／1／2 | `preset-parents.ts:91-134`；S1-04 §2.1（S1-04:45-75） |
| H8 | 名字、隻數、外觀與基因型全部由 JSON 決定 | PRD:461；S1-04:11 |
| H9 | 每隻父母的欄位只能是 `parentId、name、breedId、gender、sourceType、appearanceLayers、coatGenotype`（必填）與 `sourceMeta、portraitAssetId`（選填）；**沒有「色碼」欄位**，多加欄位會被驗證器拒絕 | `preset-parents.ts:61-72`、`:225`；`packages/contracts/src/adoption.ts:21-35` |

### 1.2 現有 14 隻與色碼對應（`#200` 擴充前之歷史基準）

> **落地現況補註（2026-12-13，Issue #224）：** 本節所列 14 隻為 `#200` 擴充前之歷史基準；本設計展開之 **42 隻（18 公、24 母＝432 組配對）**已於 `#200`（PR `#206`）寫入 `content/genetics/preset-parents.v1.json`，並已於 `#212`（PR `#225`）正式接入 Android／Web App（執行期 Game Core `CORE-SIM`，詳見 [ADR-007](../../decisions/ADR-007-adoption-live-source-and-r1-persistence.md)）。

基因型順序：`orange｜black｜dilute｜agouti｜colorpoint｜whiteSpotting｜dominantWhite｜silverInhibitor｜coatLength｜irisPigment`。毛色鍵、鼻頭／肉球依 S1-04 §2.3、§2.5（S1-04:104-129、:163-174），逐隻一致性已核對（原 14 隻均符合 H1～H7，外觀與基因型一致）。

「色碼」＝原 14 隻歷史基準那隻貓的體染色體基因型＋虹膜色素＋外觀；`orange` 依性別改寫（橘系：公 `[O]`／母 `[O,O]`；非橘：公 `[o]`／母 `[o,o]`；`O/o` 只有母）。依 D6 原 12 隻（加菲一對以外）都不調整；依 D4、D11 原 14 隻的 ID 與名字不改。

| # | parentId | 名字 | 品種／性別 | 7 層外觀（head／ears／eyes／pupil／coat／tail／body） | coatGenotype | 對應色碼 | 缺 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `sys-domestic-m-ginger-tabby` | 橘子 | 米克斯／公 | standard_round／pointed_medium／almond／amber／tabby_mackerel／long_straight／normal | O｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜Ll｜1 | `cw-domestic-ginger-tabby` | 母 |
| 2 | `sys-domestic-m-black-tuxedo` | 黑糖 | 米克斯／公 | standard_round／pointed_medium／almond／copper／bicolor_tuxedo／long_straight／normal | o｜Bb｜Dd｜aa｜CC｜Ss｜ww｜ii｜LL｜2 | `cw-domestic-black-tuxedo` | 母 |
| 3 | `sys-domestic-f-calico` | 三花妹 | 米克斯／母 | standard_round／pointed_medium／almond／amber／calico／long_straight／normal | Oo｜BB｜Dd｜Aa｜CC｜Ss｜ww｜ii｜Ll｜1 | `cw-domestic-calico` | 無（只有母） |
| 4 | `sys-domestic-f-brown-tabby` | 虎斑咪 | 米克斯／母 | standard_round／pointed_medium／almond／emerald／tabby_mackerel／long_straight／normal | oo｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜LL｜0 | `cw-domestic-brown-tabby` | 公 |
| 5 | `sys-munchkin-m-white` | 短腿雪球 | 曼赤肯／公 | standard_round／small_round／big_round／sapphire／solid／long_straight／short_legs | o｜BB｜Dd｜aa｜CC｜ss｜Ww｜ii｜Ll｜1 | `cw-munchkin-white` | 母 |
| 6 | `sys-munchkin-f-cream-bicolor` | 奶茶 | 曼赤肯／母 | standard_round／small_round／big_round／copper／bicolor_tuxedo／long_straight／short_legs | OO｜BB｜dd｜Aa｜CC｜Ss｜ww｜ii｜LL｜2 | `cw-munchkin-cream-bicolor` | 公 |
| 7 | `sys-ragdoll-m-seal-point` | 海豹 | 布偶／公 | standard_round／pointed_medium／big_round／sapphire／colorpoint／fluffy_plume／large_fluffy | o｜BB｜DD｜aa｜cscs｜ss｜ww｜ii｜ll｜1 | `cw-ragdoll-seal-point` | 母 |
| 8 | `sys-ragdoll-f-blue-bicolor-point` | 藍雙色 | 布偶／母 | standard_round／pointed_medium／big_round／sapphire／bicolor_tuxedo／fluffy_plume／large_fluffy | oo｜Bb｜dd｜aa｜cscs｜Ss｜ww｜ii｜ll｜1 | `cw-ragdoll-blue-bicolor-point` | 公 |
| 9 | `sys-british-shorthair-m-blue` | 藍胖 | 英短／公 | chubby_round／small_round／big_round／copper／solid／short_bobtail／chubby | o｜BB｜dd｜aa｜CC｜ss｜ww｜ii｜LL｜2 | `cw-british-shorthair-blue` | 母 |
| 10 | `sys-british-shorthair-f-silver-shaded` | 銀漸層 | 英短／母 | chubby_round／small_round／big_round／emerald／tabby_mackerel／short_bobtail／chubby | oo｜BB｜Dd｜AA｜CC｜ss｜ww｜Ii｜LL｜0 | `cw-british-shorthair-silver-shaded` | 公 |
| 11★ | `sys-exotic-m-cream-tabby` | 奶油加菲 | 加菲／公 | flat_face／small_round／big_round／copper／tabby_mackerel／short_bobtail／chubby | O｜BB｜dd｜Aa｜Ccs｜ss｜ww｜ii｜LL｜2 | `cw-exotic-cream-tabby` | 母 |
| 12★ | `sys-exotic-f-tortoiseshell` | 玳瑁加菲 | 加菲／母 | flat_face／small_round／big_round／copper／tortoiseshell／short_bobtail／chubby | Oo｜Bb｜DD｜aa｜CC｜ss｜ww｜ii｜Ll｜2 | `cw-exotic-tortoiseshell` | 無（只有母） |
| 13 | `sys-maine-coon-m-brown-tabby` | 大虎 | 緬因／公 | square_muzzle／tufted_large／almond／emerald／tabby_mackerel／fluffy_plume／giant_fluffy | o｜BB｜Dd｜AA｜CC｜ss｜ww｜ii｜ll｜0 | `cw-maine-coon-brown-tabby` | 母 |
| 14 | `sys-maine-coon-f-black-smoke` | 煙燻 | 緬因／母 | square_muzzle／tufted_large／almond／amber／solid／fluffy_plume／giant_fluffy | oo｜BB｜DD｜aa｜CC｜ss｜ww｜Ii｜ll｜1 | `cw-maine-coon-black-smoke` | 公 |

★＝第一版固定的加菲一對，完全不動（D4）。

**結論（`#200` 擴充前之歷史基準）：** 原 14 隻對應 14 個色碼；其中 2 個（三花、玳瑁）只有母，本來就完整；其餘 12 個色碼缺一筆（7 個缺母、5 個缺公），依 D10 全部補（見 3.2；已於 `#200` PR `#206` 寫入 JSON 並於 `#212` PR `#225` 正式接入 Android／Web App `CORE-SIM`）。

### 1.3 現況缺口（色碼模式下，`#200` 擴充前盤點）

1. 色碼展開後，「同色碼公×母」本身成為新配法：例如黑糖公×黑糖母（`Bb×Bb`、`Dd×Dd`）可讓米克斯房生出巧克力與丁香（不需調整虎斑咪）。
2. 只靠補缺仍看不到的性狀：曼赤肯長毛以外的巧克力、布偶的巧克力／丁香／火焰重點、英短的金漸層與重點色、加菲的長毛與重點色同時出現、緬因的紅虎斑與三花；這些靠新增色碼達成（3.1）。
3. 「隱性基因線索」標籤只有 `colorpoint_carrier`、`dilute_carrier`、`chocolate_carrier`、`long_coat_carrier` 四種帶因標籤（`coat-phenotype.ts:405-416`），沒有「帶非虎斑 `a`」的線索；設計以這四種帶因為主。

---

## 2. 設計原則

### 2.1 每品種 4 色碼（D9）

每品種 4 色碼：米克斯維持現有 4 個；其他 5 品種各「現有 2＋新增 2」。共 24 色碼、展開 **42 隻**（18 公＋24 母＝432 組配對），新增 28 筆（D10 補缺 12＋新色碼展開 16；**已於 `#200` PR `#206` 寫入 `content/genetics/preset-parents.v1.json`，並於 `#212` PR `#225` 正式接入 Android／Web App `CORE-SIM`**）。理由：

- 每房至少 3 公 × 4 母＝12 種配法，每個品種的主題隱性性狀（2.3）都有配法能浮現。
- 美術以品種為單位（D8），色碼只是換色；新增色碼的美術成本只取決於「是否用到該品種還沒有的花紋」，見第 5 節。
- 加菲有 7 隻（現有 2＋補缺 1＋新增 4），第一版那一對不受影響。

### 2.2 設計規則（本文件遵守的約束，不是新規格）

1. **形狀層＝品種預設**（D7）：`head／ears／eyes／tail／body` 等於品種 Trait Pool 預設（PRD §8.A.2，PRD:409-414；`content/traits/traits.v1.json`）。
2. **`coatPattern` 由基因型推導**（S1-04 §2.3，S1-04:104-129）。
3. **眼色**（D5）：一般無白（情況 D）＝虹膜色素對應色（0 綠 emerald／1 琥珀 amber／2 古銅 copper）；重點色 `cs/cs`（情況 B）＝`sapphire`；帶白斑（C）或顯性白（A）＝合法非稀有任一值，本文件除短腿雪球色碼沿用 `sapphire` 外，一律填虹膜色素對應色（S1-04:149-159）。
4. **尾巴：** 非短尾品種的尾巴與毛長一致（`ll`＝`fluffy_plume`、`L/-`＝`long_straight`，S1-04:100 的子代規則當作父母資料慣例）；英短、加菲維持 `short_bobtail`。
5. **同一色碼的公母只差 `orange` 寫法**，其他 9 個欄位（含隱性基因與 `irisPigment`）和 7 層外觀完全相同；所以同色碼公母的毛色鍵、鼻頭、肉球、隱性線索標籤也相同（S1-04 §2.3、§2.5 只看 `O` 是否存在／是否雙色，不看 `O` 的個數）。
6. **避開規格未定義的組合：** 色碼不設「銀色抑制 `I/-`＋白斑 `S/-`」（S1-04:126 未定義；子代仍可能出現，D16 接受現況，見 8.5）。
7. **每品種一個主題**（2.3），至少一種配法能讓主題隱性性狀浮現。

### 2.3 各品種主題

| 品種 | 主題（讓玩家看得到的隱性／性聯性狀） | 代表配法（色碼名♂／♀；暫名見 3.1） |
| --- | --- | --- |
| 米克斯 | 橘色性聯遺傳＋三花拆色；巧克力／丁香；長毛 | 橘子♂×三花妹、黑糖♂×黑糖色碼母、虎斑色碼公×橘子色碼母 |
| 曼赤肯 | 短腿 2:1；顯性白遮罩；100% 稀釋；巧克力／丁香；長毛 | 短腿雪球色碼公×母、藍莓色碼公×母、奶茶色碼公×藍莓色碼母 |
| 布偶 | 重點色色系（海豹、藍、巧克力、丁香、火焰、奶油、玳瑁重點） | 焦糖色碼公×花捲、藍雙色色碼公×母、焦糖色碼公×藍雙色色碼母 |
| 英短 | 藍、銀、金漸層＋隱藏重點色 | 金幣色碼公×母、銀漸層色碼公×母、藍胖色碼公×奶霜 |
| 加菲 | 隱藏的喜馬拉雅（重點色＋長毛）：布丁色碼公母本身短毛、帶長毛基因 `Ll`（D18），布丁色碼公×母子代 25% 長毛重點；巧克力 | 布丁色碼公×母、奶油加菲色碼公×母、布丁色碼公×芝麻色碼母 |
| 緬因 | 紅虎斑、銀虎斑、煙燻、三花 | 煙燻色碼公×大虎色碼母、楓糖色碼公×花花、煙燻色碼公×母 |

---

## 3. 色碼設計表

### 3.1 色碼總表（24 色碼、42 隻；公／母欄含 parentId、暫名、`coatGenotype`）

說明：

- 「現有」＝沿用現有 14 隻（ID、名字、基因型都不改，D4、D6、D11）；「補缺」＝D10 補上的另一性別；「新增」＝D9 新增的色碼。
- **暫名（PO 2026-12-11 核准，D17）：** 24 色碼、42 隻名單與全部暫名已由 PO 核准；名字之後可改，但只能改 `name`，`parentId` 不得改。暫名規則（D11）：同色碼公母各取名、不同名。現有隻保留原名；補缺的另一性別取新暫名；新增色碼（公母皆有者）色碼名給**公**，**母**另取新暫名；新增的只有母色碼沿用色碼名。全部 42 個暫名互不重複。
- `coatGenotype` 順序：`orange｜black｜dilute｜agouti｜colorpoint｜whiteSpotting｜dominantWhite｜silverInhibitor｜coatLength｜irisPigment`。每色碼除 `orange` 外，公母相同（2.2 第 5 點）。`—`＝該色碼不產生公（H3）。
- 色碼 ID 依 3.2 命名規則；`parentId` 全表唯一（H1）。

| # | 色碼 ID | 狀態 | 公：parentId／暫名／`coatGenotype` | 母：parentId／暫名／`coatGenotype` |
| --- | --- | --- | --- | --- |
| 1 | `cw-domestic-ginger-tabby` | 現有 | `sys-domestic-m-ginger-tabby`／橘子（現有）／O｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜Ll｜1 | `sys-domestic-f-ginger-tabby`／橘寶（補缺）／OO｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜Ll｜1 |
| 2 | `cw-domestic-black-tuxedo` | 現有 | `sys-domestic-m-black-tuxedo`／黑糖（現有）／o｜Bb｜Dd｜aa｜CC｜Ss｜ww｜ii｜LL｜2 | `sys-domestic-f-black-tuxedo`／奧利（補缺）／oo｜Bb｜Dd｜aa｜CC｜Ss｜ww｜ii｜LL｜2 |
| 3 | `cw-domestic-calico` | 現有 | — | `sys-domestic-f-calico`／三花妹（現有）／Oo｜BB｜Dd｜Aa｜CC｜Ss｜ww｜ii｜Ll｜1 |
| 4 | `cw-domestic-brown-tabby` | 現有 | `sys-domestic-m-brown-tabby`／阿虎（補缺）／o｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜LL｜0 | `sys-domestic-f-brown-tabby`／虎斑咪（現有）／oo｜BB｜DD｜Aa｜CC｜ss｜ww｜ii｜LL｜0 |
| 5 | `cw-munchkin-white` | 現有 | `sys-munchkin-m-white`／短腿雪球（現有）／o｜BB｜Dd｜aa｜CC｜ss｜Ww｜ii｜Ll｜1 | `sys-munchkin-f-white`／湯圓（補缺）／oo｜BB｜Dd｜aa｜CC｜ss｜Ww｜ii｜Ll｜1 |
| 6 | `cw-munchkin-cream-bicolor` | 現有 | `sys-munchkin-m-cream-bicolor`／奶酥（補缺）／O｜BB｜dd｜Aa｜CC｜Ss｜ww｜ii｜LL｜2 | `sys-munchkin-f-cream-bicolor`／奶茶（現有）／OO｜BB｜dd｜Aa｜CC｜Ss｜ww｜ii｜LL｜2 |
| 7 | `cw-munchkin-blue-bicolor` | 新增 | `sys-munchkin-m-blue-bicolor`／藍莓／o｜Bb｜dd｜aa｜CC｜Ss｜ww｜ii｜Ll｜2 | `sys-munchkin-f-blue-bicolor`／莓莓／oo｜Bb｜dd｜aa｜CC｜Ss｜ww｜ii｜Ll｜2 |
| 8 | `cw-munchkin-calico` | 新增 | — | `sys-munchkin-f-calico`／麻糬／Oo｜Bb｜Dd｜aa｜CC｜Ss｜ww｜ii｜Ll｜1 |
| 9 | `cw-ragdoll-seal-point` | 現有 | `sys-ragdoll-m-seal-point`／海豹（現有）／o｜BB｜DD｜aa｜cscs｜ss｜ww｜ii｜ll｜1 | `sys-ragdoll-f-seal-point`／可可（補缺）／oo｜BB｜DD｜aa｜cscs｜ss｜ww｜ii｜ll｜1 |
| 10 | `cw-ragdoll-blue-bicolor-point` | 現有 | `sys-ragdoll-m-blue-bicolor-point`／藍調（補缺）／o｜Bb｜dd｜aa｜cscs｜Ss｜ww｜ii｜ll｜1 | `sys-ragdoll-f-blue-bicolor-point`／藍雙色（現有）／oo｜Bb｜dd｜aa｜cscs｜Ss｜ww｜ii｜ll｜1 |
| 11 | `cw-ragdoll-flame-point` | 新增 | `sys-ragdoll-m-flame-point`／焦糖／O｜Bb｜Dd｜aa｜cscs｜ss｜ww｜ii｜ll｜2 | `sys-ragdoll-f-flame-point`／太妃／OO｜Bb｜Dd｜aa｜cscs｜ss｜ww｜ii｜ll｜2 |
| 12 | `cw-ragdoll-tortie-point` | 新增 | — | `sys-ragdoll-f-tortie-point`／花捲／Oo｜Bb｜Dd｜aa｜cscs｜ss｜ww｜ii｜ll｜0 |
| 13 | `cw-british-shorthair-blue` | 現有 | `sys-british-shorthair-m-blue`／藍胖（現有）／o｜BB｜dd｜aa｜CC｜ss｜ww｜ii｜LL｜2 | `sys-british-shorthair-f-blue`／藍妞（補缺）／oo｜BB｜dd｜aa｜CC｜ss｜ww｜ii｜LL｜2 |
| 14 | `cw-british-shorthair-silver-shaded` | 現有 | `sys-british-shorthair-m-silver-shaded`／銀河（補缺）／o｜BB｜Dd｜AA｜CC｜ss｜ww｜Ii｜LL｜0 | `sys-british-shorthair-f-silver-shaded`／銀漸層（現有）／oo｜BB｜Dd｜AA｜CC｜ss｜ww｜Ii｜LL｜0 |
| 15 | `cw-british-shorthair-golden-tabby` | 新增 | `sys-british-shorthair-m-golden-tabby`／金幣／O｜Bb｜Dd｜Aa｜Ccs｜ss｜ww｜Ii｜Ll｜2 | `sys-british-shorthair-f-golden-tabby`／金鈴／OO｜Bb｜Dd｜Aa｜Ccs｜ss｜ww｜Ii｜Ll｜2 |
| 16 | `cw-british-shorthair-blue-cream` | 新增 | — | `sys-british-shorthair-f-blue-cream`／奶霜／Oo｜Bb｜dd｜aa｜Ccs｜ss｜ww｜ii｜Ll｜2 |
| 17★ | `cw-exotic-cream-tabby` | 現有 | `sys-exotic-m-cream-tabby`／奶油加菲（現有★）／O｜BB｜dd｜Aa｜Ccs｜ss｜ww｜ii｜LL｜2 | `sys-exotic-f-cream-tabby`／布蕾（補缺）／OO｜BB｜dd｜Aa｜Ccs｜ss｜ww｜ii｜LL｜2 |
| 18★ | `cw-exotic-tortoiseshell` | 現有 | — | `sys-exotic-f-tortoiseshell`／玳瑁加菲（現有★）／Oo｜Bb｜DD｜aa｜CC｜ss｜ww｜ii｜Ll｜2 |
| 19 | `cw-exotic-seal-point` | 新增（D18） | `sys-exotic-m-seal-point`／布丁／o｜Bb｜Dd｜aa｜cscs｜ss｜ww｜ii｜**Ll**｜1 | `sys-exotic-f-seal-point`／豆花／oo｜Bb｜Dd｜aa｜cscs｜ss｜ww｜ii｜**Ll**｜1 |
| 20 | `cw-exotic-black-bicolor` | 新增 | `sys-exotic-m-black-bicolor`／芝麻／o｜Bb｜Dd｜aa｜Ccs｜Ss｜ww｜ii｜Ll｜2 | `sys-exotic-f-black-bicolor`／黑豆／oo｜Bb｜Dd｜aa｜Ccs｜Ss｜ww｜ii｜Ll｜2 |
| 21 | `cw-maine-coon-brown-tabby` | 現有 | `sys-maine-coon-m-brown-tabby`／大虎（現有）／o｜BB｜Dd｜AA｜CC｜ss｜ww｜ii｜ll｜0 | `sys-maine-coon-f-brown-tabby`／虎妞（補缺）／oo｜BB｜Dd｜AA｜CC｜ss｜ww｜ii｜ll｜0 |
| 22 | `cw-maine-coon-black-smoke` | 現有 | `sys-maine-coon-m-black-smoke`／黑煙（補缺）／o｜BB｜DD｜aa｜CC｜ss｜ww｜Ii｜ll｜1 | `sys-maine-coon-f-black-smoke`／煙燻（現有）／oo｜BB｜DD｜aa｜CC｜ss｜ww｜Ii｜ll｜1 |
| 23 | `cw-maine-coon-red-tabby` | 新增 | `sys-maine-coon-m-red-tabby`／楓糖／O｜BB｜Dd｜Aa｜CC｜ss｜ww｜ii｜ll｜1 | `sys-maine-coon-f-red-tabby`／蜜糖／OO｜BB｜Dd｜Aa｜CC｜ss｜ww｜ii｜ll｜1 |
| 24 | `cw-maine-coon-calico` | 新增 | — | `sys-maine-coon-f-calico`／花花／Oo｜Bb｜Dd｜Aa｜CC｜Ss｜ww｜ii｜ll｜0 |

合計：公 18、母 24＝42 隻（現有 14、補缺 12、新增 16）。全部 42 個 parentId 互不重複，也與現有 14 個不衝突（H1）。補缺的 12 筆與現有那隻只差 `orange` 寫法、parentId 的 `m／f`、名字。

### 3.2 色碼外觀、毛色鍵與命名／展開規則

**命名規則（D8、D12）：**

1. 色碼 ID：`cw-<品種代碼>-<色碼代碼>`。品種代碼＝`breedId` 的底線改連字號（`domestic`、`munchkin`、`ragdoll`、`british-shorthair`、`exotic`、`maine-coon`，與現有 parentId 用法一致）；色碼代碼為小寫英文連字號。**色碼 ID 只是命名與設計單位，不寫入 JSON**（H9：驗證器不接受額外欄位）。
2. parentId：`sys-<品種代碼>-<m|f>-<色碼代碼>`。現有 14 個 parentId 全部符合這個規則（見 1.2）。
3. `orange`：橘系色碼 公 `["O"]`／母 `["O","O"]`；非橘 公 `["o"]`／母 `["o","o"]`；雙色 `O/o` 只產生母 `["O","o"]`（H3、H4）。
4. 其他欄位：公母完全相同（9 個基因座、`irisPigment`、7 層外觀、`breedId`、`sourceType: "system"`、`portraitAssetId: null`）；`name` 依 D11 公母各取名。

**補缺 12 筆（D10，全部補）：**

- 缺母（7）：`sys-domestic-f-ginger-tabby`（橘寶）、`sys-domestic-f-black-tuxedo`（奧利）、`sys-munchkin-f-white`（湯圓）、`sys-ragdoll-f-seal-point`（可可）、`sys-british-shorthair-f-blue`（藍妞）、`sys-exotic-f-cream-tabby`（布蕾）、`sys-maine-coon-f-brown-tabby`（虎妞）
- 缺公（5）：`sys-domestic-m-brown-tabby`（阿虎）、`sys-munchkin-m-cream-bicolor`（奶酥）、`sys-ragdoll-m-blue-bicolor-point`（藍調）、`sys-british-shorthair-m-silver-shaded`（銀河）、`sys-maine-coon-m-black-smoke`（黑煙）

`sys-exotic-f-cream-tabby` 與第一版加菲同色碼，不改動第一版那兩隻（D4）。

**外觀與推導（每色碼；形狀層一律等於品種預設）：**

| # | 色碼名 | 7 層外觀（head／ears／eyes／pupil／coat／tail／body） | 毛色鍵／基準色 | 鼻頭／肉球 | 隱性基因線索標籤 |
| --- | --- | --- | --- | --- | --- |
| 1 | 橘子 | standard_round／pointed_medium／almond／amber／tabby_mackerel／long_straight／normal | ginger `#DF7D38` | brick_pink／pink | long_coat_carrier |
| 2 | 黑糖 | standard_round／pointed_medium／almond／copper／bicolor_tuxedo／long_straight／normal | black `#2B2B2B`（賓士） | mottled_pink／mottled（濃） | dilute_carrier、chocolate_carrier、white_spotting_expression |
| 3 | 三花妹 | standard_round／pointed_medium／almond／amber／calico／long_straight／normal | calico_black `#D98245`＋`#2E2E2E` | mottled_pink／mottled（濃） | calico_tricolor_expression、dilute_carrier、white_spotting_expression、long_coat_carrier |
| 4 | 虎斑咪 | standard_round／pointed_medium／almond／emerald／tabby_mackerel／long_straight／normal | black_tabby `#7E6B5A` | terracotta／charcoal | （無） |
| 5 | 短腿雪球 | standard_round／small_round／big_round／sapphire／solid／long_straight／short_legs | white `#F8F8F8` | pink／pink | dominant_white_expression、dilute_carrier、long_coat_carrier |
| 6 | 奶茶 | standard_round／small_round／big_round／copper／bicolor_tuxedo／long_straight／short_legs | cream `#F0D6B4`（奶油白） | brick_pink／pink | dilute_cream_expression、white_spotting_expression |
| 7 | 藍莓 | standard_round／small_round／big_round／copper／bicolor_tuxedo／long_straight／short_legs | blue `#7C8690`（藍白賓士） | mottled_pink `#E89FA6`／mottled `#F0B7BF`＋`#7A7885` | dilute_blue_expression、chocolate_carrier、white_spotting_expression、long_coat_carrier |
| 8 | 麻糬 | standard_round／small_round／big_round／amber／calico／long_straight／short_legs | calico_black `#D98245`＋`#2E2E2E` | mottled_pink／mottled（濃） | calico_tricolor_expression、dilute_carrier、chocolate_carrier、white_spotting_expression、long_coat_carrier |
| 9 | 海豹 | standard_round／pointed_medium／big_round／sapphire／colorpoint／fluffy_plume／large_fluffy | colorpoint_seal `#FAF5EE`＋`#4A3728` | seal_point `#3F2E23` | inherited_colorpoint、long_coat_expression |
| 10 | 藍雙色 | standard_round／pointed_medium／big_round／sapphire／bicolor_tuxedo／fluffy_plume／large_fluffy | colorpoint_blue `#FAF5EE`＋`#6B7A8F`（雙色重點） | pink／mottled_pink | inherited_colorpoint、dilute_blue_expression、chocolate_carrier、white_spotting_expression、long_coat_expression |
| 11 | 焦糖 | standard_round／pointed_medium／big_round／sapphire／colorpoint／fluffy_plume／large_fluffy | colorpoint_flame `#FAF5EE`＋`#D97236` | flame_point `#E89993`／同左 | inherited_colorpoint、dilute_carrier、chocolate_carrier、long_coat_expression |
| 12 | 花捲 | standard_round／pointed_medium／big_round／sapphire／colorpoint／fluffy_plume／large_fluffy | colorpoint_tortie `#FAF5EE`＋`#8F5638` | tortie_point `#E89993`／同左 | inherited_colorpoint、tortoiseshell_expression、dilute_carrier、chocolate_carrier、long_coat_expression |
| 13 | 藍胖 | chubby_round／small_round／big_round／copper／solid／short_bobtail／chubby | blue `#7C8690` | blue_gray／mauve_gray | dilute_blue_expression |
| 14 | 銀漸層 | chubby_round／small_round／big_round／emerald／tabby_mackerel／short_bobtail／chubby | silver_tabby `#D8DEE3` | terracotta／charcoal | dilute_carrier、silver_inhibitor_expression |
| 15 | 金幣 | chubby_round／small_round／big_round／copper／tabby_mackerel／short_bobtail／chubby | ginger_golden `#D9A760`（金漸層） | brick_pink／pink | colorpoint_carrier、dilute_carrier、chocolate_carrier、golden_shaded_expression、long_coat_carrier |
| 16 | 奶霜 | chubby_round／small_round／big_round／copper／tortoiseshell／short_bobtail／chubby | tortoiseshell_blue_cream `#ECD4B3`＋`#7A8591` | mottled_dark `#7A5656`／mottled `#F0B7BF`＋`#7A7885` | colorpoint_carrier、tortoiseshell_expression、dilute_cream_expression、chocolate_carrier、long_coat_carrier |
| 17★ | 奶油加菲 | flat_face／small_round／big_round／copper／tabby_mackerel／short_bobtail／chubby | cream `#F0D6B4` | brick_pink／pink | colorpoint_carrier、dilute_cream_expression |
| 18★ | 玳瑁加菲 | flat_face／small_round／big_round／copper／tortoiseshell／short_bobtail／chubby | tortoiseshell_black `#D98245`＋`#2E2E2E` | mottled_dark／mottled（濃） | tortoiseshell_expression、chocolate_carrier、long_coat_carrier |
| 19 | 布丁 | flat_face／small_round／big_round／sapphire／colorpoint／short_bobtail／chubby | colorpoint_seal `#FAF5EE`＋`#4A3728`（短毛喜馬拉雅外觀；`Ll` 帶長毛基因，D18） | seal_point `#3F2E23`／同左 | inherited_colorpoint、dilute_carrier、chocolate_carrier、**long_coat_carrier** |
| 20 | 芝麻 | flat_face／small_round／big_round／copper／bicolor_tuxedo／short_bobtail／chubby | black `#2B2B2B`（黑白賓士） | mottled_pink／mottled（濃） | colorpoint_carrier、dilute_carrier、chocolate_carrier、white_spotting_expression、long_coat_carrier |
| 21 | 大虎 | square_muzzle／tufted_large／almond／emerald／tabby_mackerel／fluffy_plume／giant_fluffy | black_tabby `#7E6B5A` | terracotta／charcoal | dilute_carrier、long_coat_expression |
| 22 | 煙燻 | square_muzzle／tufted_large／almond／amber／solid／fluffy_plume／giant_fluffy | smoke_black `#3A3D40` | charcoal／charcoal | silver_inhibitor_expression、long_coat_expression |
| 23 | 楓糖 | square_muzzle／tufted_large／almond／amber／tabby_mackerel／fluffy_plume／giant_fluffy | ginger `#DF7D38`（紅虎斑） | brick_pink／pink | dilute_carrier、long_coat_expression |
| 24 | 花花 | square_muzzle／tufted_large／almond／emerald／calico／fluffy_plume／giant_fluffy | calico_black `#D98245`＋`#2E2E2E` | mottled_pink／mottled（濃） | calico_tricolor_expression、dilute_carrier、chocolate_carrier、white_spotting_expression、long_coat_expression |

此表的色碼名＝該色碼「現有那隻」或「新增公」的暫名（母暫名見 3.1）。新增 10 個色碼的基因型、外觀、毛色鍵、鼻頭肉球與標籤依 3.4 規則逐一推導；第 19 列（布丁）依 D18 為 `Ll`：毛長依 S1-04 §2 第 3 點（S1-04:100）「`coatLength` 含任一 `'L'` → `'short'`（短毛）」，所以父母表現為短毛、帶長毛基因，標籤為 `long_coat_carrier`（與 1.2 表 `Ll` 者如橘子、三花妹一致）；加菲 `tail` 本就固定 `short_bobtail`（2.2 第 4 點），7 層外觀不變。外觀一致性（依 G4、G5、G6）：

- `coatPattern`：藍莓、芝麻（純 `o`、`aa`、`S`）→ bicolor_tuxedo；麻糬、花花（`O/o`、`S`）→ calico；焦糖、花捲、布丁（`cs/cs`、`s/s`）→ colorpoint；金幣、楓糖（純 `O`、`s/s`）→ tabby_mackerel；奶霜（`O/o`、`s/s`）→ tortoiseshell。
- `pupilColor`：重點色 3 個＝sapphire（情況 B）；藍莓、麻糬、芝麻、花花屬情況 C，依 D5 填虹膜色素對應色（copper／amber／copper／emerald）；金幣、奶霜、楓糖屬情況 D＝虹膜色素對應色。
- `tail`：曼赤肯新增 2 個 `Ll`→long_straight；布偶、緬因新增皆 `ll`→fluffy_plume；英短、加菲 short_bobtail。

### 3.3 擴充機制（D12：X1）

沿用每隻一筆的資料格式，色碼由 parentId 命名規則隱含（3.2）；不改資料格式、不新增色碼表檔。一次性前置作業由 #200 處理（第 8 節），原因（已查證）：

| # | 會擋住「新增色碼不需改程式」的地方 | 現況 | 出處 |
| --- | --- | --- | --- |
| K1 | config-loader 內建備援清單 | `defaults-preset-parents.ts` 是寫死的父母清單，測試要求它和 JSON 逐值相同；JSON 每加一筆就得同步改 `.ts` | `packages/config-loader/src/defaults-preset-parents.ts:1-12`；`packages/config-loader/test/preset-parents.test.ts:62-63` |
| K2 | fixture 雜湊 | `fixture-core.v1.json` 記錄 `content/genetics/*.json` 的 SHA-256，測試要求等於目前檔案；JSON 一改就要重新產生 fixture（產生器已存在，不需改程式） | `packages/adoption-flow/fixtures/fixture-core.v1.json:8520`；`packages/adoption-flow/test/fixture-core.test.ts:57-63`；`packages/adoption-flow/src/node/generate.ts:23-30` |
| K3 | apps 測試寫死數量 | Web 寫死「14 位、7 公 7 母」；Android 寫死「其餘 12 位」 | `apps/web-vertical-slice/test/view-model.test.ts:34-50`；`apps/android-vertical-slice/test/view-model-drift.test.ts:166-175` |
| K4 | 美術母片清單 | Android 以靜態 `require` 逐檔列出母片；合成器、fixture 產生器只讀 `assets/cats/exotic_flat_face/` | `apps/android-vertical-slice/src/compose/parts-assets.ts:18-32`；`packages/adoption-flow/src/node/generate.ts:21`；`packages/cat-compositor/src/preview-cli.ts:208` |

不會擋住的地方（已查證）：Web／Android 選父母畫面直接 import JSON 列出父母，可選與否由 adoption-flow 提供的配對決定，不寫死 ID（`apps/web-vertical-slice/src/view-model/parents.ts:4-12`、`:59-81`；Android 同名檔 `:5-13`）；local-sandbox 的 API 測試依清單長度比對（`apps/local-sandbox/test/sandbox-litter-api.test.ts:104-120`）；毛色由基因型即時推導、換色呈現，新色碼不需新的顏色資料（S1-04:25、§2.3）。

**#200 處理 K1-b、K3、K4 之後，日後新增一個色碼的步驟**（全部是資料與產生檔，不改程式）：

1. 在 `content/genetics/preset-parents.v1.json` 依 3.2 命名／展開規則新增 2 筆（雙色色碼只新增 1 筆母），公母各取名（D11）。
2. 確認色碼的 `coatPattern` 屬於該品種已有遮罩的花紋（K4 完成、每品種補齊 5 種花紋遮罩後一定成立，見 5.5）。
3. 執行既有 fixture 產生器更新 `fixture-core.v1.json` 的雜湊（K2；產生指令**未驗證**）。
4. 執行驗證與測試：`validatePresetParentsConfig`、既有測試（含 D13 一致性測試）、`scripts/check-shinuan-integrity.mjs`。
5. 色碼名、基因型、暫名仍須 PO 核准（屬父母資料內容，非核心規則）。

### 3.4 推導依據（全節共用）

| 代號 | 規則 | 出處 |
| --- | --- | --- |
| G1 | 子代性別 50/50 | PRD:470；S1-04:88-89 |
| G2 | 母寶＝爸爸的 X＋媽媽隨機一條 X；公寶 98%＝媽媽隨機一條 X；具雙色條件（媽媽 `O/o`，或爸爸 X 與媽媽給的 X 不同）時公寶 2% 為 XXY `['O','o']`；爸媽皆純 `O` 或皆純 `o` 不會出現 XXY | PRD:471-474；S1-04:90-97 |
| G3 | 8 個常染色體座位各自 50/50 自雙親取一個等位基因 | PRD:476；S1-04:98-99 |
| G4 | 上位效應：`W` 純白 > `cs/cs` 重點（`S`→雙色重點、`s/s`→經典重點）> `O/o` 三花（`S`）／玳瑁（`s/s`）> 純橘恆帶虎斑（`S`→雙色；`D/-`＋`I/-`→金漸層）> 純 `o`（`I`：`A`→銀虎斑、`aa`→煙燻；`i/i`：`A`→虎斑、`aa`→純色；`S`→雙色） | PRD:476；S1-04:104-129 |
| G5 | `ll`＝長毛；含任一 `L`＝短毛；非短尾子代長毛→`fluffy_plume`、短毛→`long_straight` | PRD:477；S1-04:100 |
| G6 | 眼色：`W` 35% 藍／15% 異色／50% 虹膜；`cs/cs` 100% 藍；`S` 5% 藍／5% 異色／90% 虹膜；其餘 100% 虹膜 | PRD:479-483；S1-04:149-159 |
| G7 | 虹膜色素：和為偶數→25% 淺一階／50% 中點／25% 深一階（夾在 0～2；(0,0)＝75% 綠／25% 琥珀，(2,2)＝25% 琥珀／75% 古銅）；和為奇數→50/50 | PRD:484-486；S1-04:139-148 |
| G8 | 鼻頭／肉球由基因型確定 | PRD:478；S1-04:163-174 |
| G9 | 雙曼赤肯 2/3 短腿；單親曼赤肯 50% 短腿／25% 另一方體型／25% normal | PRD:488；S1-04:183 |
| G10 | 雙加菲 90% 扁臉／10% standard_round；單親 60/40 | PRD:443-444；S1-04:184 |
| G11 | 非曼赤肯／非加菲雙親不會變異出短腿或扁臉 | PRD:489；S1-04:187 |

以下機率都是**表現型機率推導**，不是固定 seed 的實際輸出；星空稀有突變（2.5%～5%）會覆寫花紋，表中不另扣除。「像爸／像媽／驚喜」三分類百分比（`calculatePairingPreviewProbability`，S1-04:194-207）**未計算：未驗證**。標「（摘要）」的配法只列結論、未逐項展開，結果亦未以程式重新驗證。

### 3.5 各品種配法推導

記號：「女」＝母寶（佔全胎 50%）；「男」＝公寶（佔 50%，具雙色條件時其中 2%＝全胎 1% 為 XXY）。配法以「色碼名♂／♀」表示該色碼的公／母（暫名對照見 3.1；因 D11 公母不同名，例如「橘子♂」＝橘子、「橘子♀」＝橘寶）。

#### 米克斯（公：橘子、黑糖、阿虎；母：橘寶、奧利、三花妹、虎斑咪）

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 橘子♂ × 三花妹 | 女 50% 橘、50% 三花／玳瑁；男 49% 橘／49% 非橘＋XXY 1%；`Ll×Ll` 長毛 25% | 三花媽拆色；長毛（蓬尾）25% |
| 黑糖♂ × 黑糖♀（新配法） | 全 `o`、無 XXY（G2）；`Bb×Bb`、`Dd×Dd`（G3）；`aa` 全純色；`Ss×Ss` 白斑 75%；`LL` 無長毛 | 底色：黑 56.25%／藍 18.75%／**巧克力 18.75%**／**丁香 6.25%**；帶白（賓士）75%；虹膜 2+2→琥珀 25%／古銅 75%（G7；帶白者依 G6 情況 C） |
| 橘子♂ × 橘子♀（新配法） | 爸媽皆純 `O`→全橘、無 XXY；`ss` 全虎斑；`DD` 無稀釋；`Ll×Ll` 長毛 25% | 全胎橘虎斑；長毛 25%；虹膜 1+1→25/50/25 |
| 虎斑♂ × 橘子♀ | 女：爸 `o`＋媽 `O`→100% `O/o`，`ss`→玳瑁；男：媽只給 `O`，爸 `o`≠`O` 具雙色條件→49% 橘虎斑＋XXY 1%（`ss`→公玳瑁） | 玳瑁女兒 50%；橘虎斑兒子 49%；**XXY 公玳瑁 1%**；長毛 0%（`LL×Ll`） |
| 黑糖♂ × 橘子♀（新配法） | 女 100% `O/o`，`Ss×ss` 50% 白斑→三花 25%／玳瑁 25%；男 49% 橘（白斑 50%→橘白雙色）＋XXY 1% | 三花 25%、玳瑁 25%；巧克力、稀釋 0%（`BB`、`DD` 媽） |
| 虎斑♂ × 三花妹 | 女 50% `O/o`（`ss×Ss` 50% 三花）、50% 非橘；男 49%/49%＋XXY 1%；非橘 `Aa×Aa` 虎斑 75%；`LL×Ll` 無長毛 | 三花媽拆色；虹膜 0+1→綠／琥珀各 50% |
| 黑糖♂ × 三花妹、黑糖♂ × 虎斑咪、橘子♂ × 虎斑咪（摘要） | 依 G1～G7 推導 | 稀釋 25%／玳瑁女兒 50% 等（未逐項展開） |

#### 曼赤肯（公：短腿雪球、奶酥、藍莓；母：湯圓、奶茶、莓莓、麻糬）

所有配法雙親皆曼赤肯：短腿 2/3（G9）。

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 短腿雪球♂ × 短腿雪球♀（新配法） | `Ww×Ww`→`W/-` 75% 純白（G4 第 1 層）；非白 25%：`Dd×Dd` 稀釋 25%、`aa`、`o`→純黑／藍；`Ll×Ll` 長毛 25%；全 `o`、無 XXY | 純白 75%（眼色 G6 情況 A：藍 35%／異色 15%／虹膜 50%）；非白：黑 18.75%、藍 6.25% |
| 藍莓♂ × 藍莓♀（新色碼） | 全 `o`、無 XXY；`dd` 100% 稀釋；`Bb×Bb` 25% `bb`→丁香；`Ss×Ss` 白斑 75%；`Ll×Ll` 長毛 25% | 藍 75%、**丁香 25%**；長毛（蓬尾）25% |
| 奶茶♂（奶酥）× 藍莓♀（莓莓） | 女：爸 `O`＋媽 `o`→100% `O/o`；男：媽只給 `o`，爸 `O`≠`o` 具雙色條件→49% 非橘＋XXY 1%；`dd×dd` 100% 稀釋；`Ss×Ss` 75%；`Aa×aa` 虎斑 50% | 藍乳三花 37.5%、藍乳玳瑁 12.5%；兒子藍／藍虎斑（多數帶白）；**稀釋 100%**（對應 S1-04:245「`dd × dd` 100% 稀釋」案例） |
| 奶茶♂ × 奶茶♀（新配法） | 爸媽皆純 `O`→全橘、無 XXY；`dd`→奶油 100%；`Ss×Ss` 75% 雙色 | 奶油白雙色 75%、奶油虎斑 25% |
| 藍莓♂ × 麻糬（摘要） | 依 G1～G7 推導 | 非橘子代底色：黑 37.5%／藍 37.5%／巧克力 12.5%／丁香 12.5%；長毛 25% |
| 藍莓♂ × 奶茶♀（摘要） | 依 G1～G7 推導 | 稀釋 100%；女 100% 三花／玳瑁 |
| 短腿雪球♂ × 麻糬、短腿雪球♂ × 奶茶♀（摘要） | 依 G1～G7 推導 | 純白 50%；XXY 彩蛋名稱落差見 8.5 |

#### 布偶（公：海豹、藍調、焦糖；母：可可、藍雙色、太妃、花捲；全部 `cs/cs`、`ll`→子代 100% 藍眼、100% 長毛）

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 焦糖♂ × 花捲 | 女 50% 火焰／奶油重點、50% 玳瑁重點；男 49%/49%＋XXY 1%；`Dd×Dd`、`Bb×Bb` 各 25% | 海豹、藍、巧克力、丁香、火焰、奶油、玳瑁重點 7 種都可能出現 |
| 藍雙色♂（藍調）× 藍雙色♀ | 全 `o`、無 XXY；`dd` 全藍系；`Bb×Bb` 25% 丁香；`Ss×Ss` 75% 雙色重點 | 藍重點 75%、**丁香重點 25%**；雙色重點 75%／經典重點 25% |
| 焦糖♂ × 焦糖♀（太妃，新色碼） | 爸媽皆純 `O`、無 XXY；`Dd×Dd` | 火焰重點 75%、**奶油重點 25%** |
| 藍雙色♂（藍調）× 焦糖♀（太妃） | 女：爸 `o`＋媽 `O`→100% 玳瑁重點（`dd×Dd` 50% 藍乳）；男：媽只給 `O`、具雙色條件→49% 火焰／奶油重點＋XXY 1%；`Ss×ss` 50% 雙色重點 | 玳瑁重點女兒 50%；火焰重點兒子約 24.5%、奶油重點約 24.5% |
| 焦糖♂ × 藍雙色♀（摘要） | 依 G1～G7 推導 | 男寶底色：海豹、藍、巧克力重點、丁香重點；女寶玳瑁／藍乳重點 |
| 海豹♂ × 海豹♀（可可） | 同基因型；全 `o`、`BB`、`DD`、`ss` | 100% 海豹重點（穩定色系） |

#### 英短（公：藍胖、銀河、金幣；母：藍妞、銀漸層、金鈴、奶霜）

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 金幣♂ × 金幣♀（金鈴，新色碼） | 爸媽皆純 `O`、無 XXY；`Ccs×Ccs` 重點 25%（火焰／奶油重點，100% 藍眼）；非重點 75% 中：`D/-` 3/4、`I/-` 3/4；`Ll×Ll` 長毛 25% | **金漸層 42.19%**（3/4×3/4×3/4）、橘虎斑 14.06%、奶油虎斑 18.75%、**重點色 25%** |
| 銀漸層♂（銀河）× 銀漸層♀ | 全 `o`、無 XXY；`AA` 全虎斑；`Ii×Ii` 75% 銀；`Dd×Dd` | **銀虎斑 75%**、黑虎斑 18.75%、藍虎斑 6.25%；虹膜 0+0→綠 75%／琥珀 25% |
| 銀漸層♂（銀河）× 金幣♀（金鈴） | 女：100% `O/o`→玳瑁（`Dd×Dd` 25% 藍乳）；男：媽只給 `O`、具雙色條件→49% 純橘＋XXY 1%；`Ii×Ii` 75% `I` | 玳瑁女兒 50%；兒子金漸層約 27.56%、橘虎斑約 9.19%、奶油虎斑約 12.25% |
| 藍胖♂ × 藍胖♀（藍妞） | 同基因型，全部純合 | 100% 藍色（穩定色系）；虹膜 2+2→琥珀 25%／古銅 75% |
| 金幣♂ × 奶霜、藍胖♂ × 奶霜、金幣♂ × 銀漸層♀、藍胖♂ × 銀漸層♀（摘要） | 依 G1～G7 推導 | 重點色英短 25%、稀釋 100% 等（未逐項展開） |

#### 加菲（公：奶油加菲★、布丁、芝麻；母：布蕾、玳瑁加菲★、豆花、黑豆；雙親皆加菲→扁臉 90%，G10）

布丁、豆花（色碼 `cw-exotic-seal-point`）依 D18 為 `Ll`（短毛、帶長毛基因）；毛長依 S1-04:100：`ll`→長毛、含任一 `L`→短毛（G5）。

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 布丁♂ × 布丁♀（豆花，新色碼） | 全 `cs/cs`、無 XXY；`Bb×Bb`、`Dd×Dd`；**`Ll×Ll`→`ll` 25%（長毛）、`L/-` 75%（短毛）（D18）** | **100% 重點色（喜馬拉雅外觀）**：海豹 56.25%、藍 18.75%、巧克力 18.75%、丁香 6.25%；其中**長毛 25%**（如長毛海豹重點 14.06%＝56.25%×25%）、短毛 75% |
| 奶油加菲♂★ × 奶油加菲♀（布蕾） | 爸媽皆純 `O`、無 XXY；`dd`→奶油；`Ccs×Ccs` 重點 25% | 奶油虎斑 75%、**奶油重點 25%**（第一版公貓的隱藏 `cs` 在這裡浮現） |
| 布丁♂ × 奶油加菲♀（布蕾） | 女 100% `O/o`；男：媽只給 `O`、具雙色條件→49% 純橘＋XXY 1%；`cscs×Ccs` 重點 50%；`Dd×dd` 稀釋 50%；`Ll×LL`→全部 `L/-` 無長毛（0%） | 玳瑁重點女兒 25%、火焰／奶油重點兒子約 24.5% |
| 芝麻♂ × 芝麻♀（黑豆，新色碼） | 全 `o`、無 XXY；`Ccs×Ccs` 25%；`Ll×Ll` 25%；`Bb×Bb`、`Dd×Dd`；`Ss×Ss` 75% | 重點 25%（多數為雙色重點）；長毛重點 6.25%；巧克力 25%、丁香 6.25% |
| 芝麻♂ × 玳瑁加菲★ | 女 50% `O/o`（`Ss×ss` 50% 三花）、50% 非橘；男 49%/49%＋XXY 1%；`Bb×Bb` 巧克力 25%；`Ll×Ll` 長毛 25%；`Ccs×CC` 不浮現 | 長毛 25%；巧克力底色 25% |
| 布丁♂ × 芝麻♀（黑豆） | 全 `o`、無 XXY；`cscs×Ccs` 重點 50%；**`Ll×Ll` 長毛 25%（D18）**；長毛重點＝50%×25%＝12.5%；其餘（底色、白斑）依 G3、G4 推導 | 重點 50%、長毛 25%、**長毛重點 12.5%** |
| 布丁♂ × 玳瑁加菲★ | `cscs×CC`→全 `Ccs`，不出現重點（0%）；**`Ll×Ll` 長毛 25%（D18）**；其餘（性別、橘系／玳瑁、巧克力）依 G1～G4 推導 | 長毛 25%；重點 0% |
| 奶油加菲♂★ × 芝麻♀（黑豆） | 不含布丁；依 G3、G5 推導 | 長毛 `LL×Ll` 0%、重點 25% |
| 奶油加菲♂★ × 玳瑁加菲★（第一版） | 本文件不改這兩隻 | 與第一版現況相同 |

#### 緬因（公：大虎、黑煙、楓糖；母：虎妞、煙燻、蜜糖、花花；全部 `ll`→子代 100% 長毛）

| 配法 | 推導 | 代表性子代（全胎機率） |
| --- | --- | --- |
| 煙燻♂（黑煙）× 大虎♀（虎妞） | 全 `o`；`aa×AA`→全 `Aa` 虎斑；`Ii×ii` 銀 50%；`DD×Dd` 無稀釋 | **銀虎斑 50%**、黑虎斑 50% |
| 煙燻♂（黑煙）× 煙燻♀ | 全 `o`、`aa`；`Ii×Ii` 75% `I` | **煙燻黑 75%**、純黑 25% |
| 大虎♂ × 大虎♀（虎妞） | `AA` 全虎斑；`Dd×Dd` | 黑虎斑 75%、藍虎斑 25%；虹膜 0+0→綠 75% |
| 楓糖♂ × 楓糖♀（蜜糖，新色碼） | 爸媽皆純 `O`、無 XXY；`ss` 全虎斑；`Dd×Dd` | 紅虎斑 75%、奶油虎斑 25% |
| 煙燻♂（黑煙）× 楓糖♀（蜜糖） | 女 100% 玳瑁；男：媽只給 `O`、具雙色條件→49% 純橘＋XXY 1%；`Ii×ii` 50% `I`→純橘＋`D/-`＋`I/-` 為金漸層色（G4、S1-04:124） | 玳瑁女兒 50%；兒子紅虎斑約 24.5%、金漸層色約 24.5% |
| 楓糖♂ × 花花、楓糖♂ × 煙燻♀、大虎♂ × 花花、大虎♂ × 煙燻♀（摘要） | 依 G1～G7 推導 | 紅白雙色、藍乳三花、銀虎斑等（未逐項展開） |

虹膜色素在重點色與純白子代身上被蓋住但仍遺傳（S1-04:154、G6），跨品種配種時才看得到。

---

## 4. 規則符合性自查表（逐色碼，含展開後的公母）

檢查項：H3＝公貓非三花／玳瑁；H4＝`orange` 長度符合性別；H5＝無稀有突變；R1＝非（扁臉＋giant_fluffy）；R2＝非（colorpoint＋amber）；R3＝非（folded_tip＋giant_fluffy）（相容規則 1～3，PRD §8.A.3）。同色碼公母的 7 層外觀相同，所以 H5、R1～R3 結果相同；H3、H4 逐性別判定。

| # | 色碼 | 公：H3／H4 | 母：H4 | H5 | R1 | R2 | R3 | 結論 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 橘子 | 符合（tabby）／符合 `[O]` | 符合 `[O,O]` | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 2 | 黑糖 | 符合（bicolor）／符合 `[o]` | 符合 `[o,o]` | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 3 | 三花妹 | 不產生公 | 符合 `[O,o]` | 符合 | 符合 | 符合 | 符合 | 符合 |
| 4 | 虎斑咪 | 符合（tabby）／符合 `[o]` | 符合 | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 5 | 短腿雪球 | 符合（solid）／符合 | 符合 `[o,o]` | 符合（sapphire 非稀有） | 符合 | 符合 | 符合 | 公母皆符合 |
| 6 | 奶茶 | 符合（bicolor）／符合 `[O]` | 符合 `[O,O]` | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 7 | 藍莓（新） | 符合（bicolor）／符合 | 符合 | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 8 | 麻糬（新） | 不產生公 | 符合 | 符合 | 符合 | 符合 | 符合 | 符合 |
| 9 | 海豹 | 符合（colorpoint）／符合 | 符合 | 符合 | 符合 | 符合（sapphire） | 符合 | 公母皆符合 |
| 10 | 藍雙色 | 符合（bicolor）／符合 `[o]` | 符合 | 符合 | 符合 | 符合（非 colorpoint） | 符合 | 公母皆符合 |
| 11 | 焦糖（新） | 符合（colorpoint）／符合 `[O]` | 符合 `[O,O]` | 符合 | 符合 | 符合（sapphire） | 符合 | 公母皆符合 |
| 12 | 花捲（新） | 不產生公 | 符合 | 符合 | 符合 | 符合（sapphire） | 符合 | 符合 |
| 13 | 藍胖 | 符合（solid）／符合 | 符合 | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 14 | 銀漸層 | 符合（tabby）／符合 `[o]` | 符合 | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 15 | 金幣（新） | 符合（tabby）／符合 `[O]` | 符合 `[O,O]` | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 16 | 奶霜（新） | 不產生公 | 符合 | 符合 | 符合 | 符合 | 符合 | 符合 |
| 17★ | 奶油加菲 | 符合（tabby）／符合 | 符合 `[O,O]` | 符合 | 符合（body chubby） | 符合 | 符合 | 公母皆符合 |
| 18★ | 玳瑁加菲 | 不產生公 | 符合 | 符合 | 符合（body chubby） | 符合 | 符合 | 符合 |
| 19 | 布丁（新；D18 `Ll`） | 符合（colorpoint）／符合 | 符合 | 符合 | 符合（body chubby） | 符合（sapphire） | 符合 | 公母皆符合（`coatLength` 改 `Ll` 屬合法等位基因，H7 符合；7 層外觀不變，H3～H6 結果不變） |
| 20 | 芝麻（新） | 符合（bicolor）／符合 | 符合 | 符合 | 符合（body chubby） | 符合 | 符合 | 公母皆符合 |
| 21 | 大虎 | 符合（tabby）／符合 | 符合 `[o,o]` | 符合 | 符合（head 非扁臉） | 符合 | 符合（ears tufted_large） | 公母皆符合 |
| 22 | 煙燻 | 符合（solid）／符合 `[o]` | 符合 | 符合 | 符合 | 符合 | 符合 | 公母皆符合 |
| 23 | 楓糖（新） | 符合（tabby）／符合 `[O]` | 符合 `[O,O]` | 符合 | 符合（head square_muzzle） | 符合 | 符合 | 公母皆符合 |
| 24 | 花花（新） | 不產生公 | 符合 | 符合 | 符合 | 符合 | 符合 | 符合 |

H1：42 個 parentId 互不重複——符合。H2：6 品種各至少 1 公 1 母（各 3 公 4 母）——符合。H7：所有等位基因在合法集合內、`irisPigment` 0～2——符合。H9：展開後每筆只用現有欄位（X1，D12）——符合。以上為人工對照，**未以 `validatePresetParentsConfig` 實際執行：未驗證**（本文件不改 JSON、不執行程式）。

---

## 5. 美術零件需求表（依色碼、以品種為單位，不分公母）

### 5.1 判定方式

- 零件檔名鍵 `<part>__<variant>__<layer>.png`；帶毛零件需 `fur_base`＋`linework`，眼眶只需 `linework`（`asset-pool.ts:52-53`、`compositor.ts:375`、`:494`）。
- 花紋→適用零件→遮罩層名：`packages/cat-compositor/src/constants.ts:112-131`：colorpoint＝head、ear_L/R、手腳、tail；tabby_mackerel＝head、body_torso、手腳、tail；bicolor_tuxedo＝head、body_torso、手腳；calico＝head、body_torso、ear_L/R、tail（patch_a＋patch_b）；tortoiseshell＝同 calico 但只用 patch_b；solid 不需遮罩。
- 「已有」＝`assets/cats/exotic_flat_face/` 下檔名完全相符（附檔名，以目錄清單核對）。其他品種的資料夾名稱目前沒有慣例，下表為**推定檔名**（不含資料夾）。
- 缺形狀變體時合成器回退到測試貓基準（`constants.ts:134-140`），即 F-5 暫代，**不算已有**；缺花紋遮罩時該零件畫成單色、不出警告（`compositor.ts:547-558`，見 D14、8.4）。
- 色碼只影響顏色（由基因型推導、即時換色），**不影響零件需求**；同品種同花紋的色碼共用同一組遮罩。

### 5.2 共用零件（全品種）

| 零件 | 檔名 | 狀態 |
| --- | --- | --- |
| 虹膜、鼻頭、肉球、手腳底圖、胸前蓬毛、表情 | `assets/cats/exotic_flat_face/` 下既有檔（全品種共用） | 已有 |
| 手腳花紋遮罩 | `arm_L／arm_R／leg_L／leg_R__standard__mask_tabby_mackerel.png`、`__mask_bicolor_tuxedo.png`、`__mask_colorpoint.png`（12 檔，推定檔名） | **缺，U-7b 前置**（第一版加菲也缺） |

### 5.3 各品種形狀零件

| 品種 | 形狀零件（推定檔名） | 已有 | 缺（U-7b 前置） |
| --- | --- | --- | --- |
| 加菲 | `head__flat_face`、`ear_L／R__small_round`、`eye_socket_L／R__big_round`、`body_torso__chubby`、`tail__short_bobtail` | 全部 | 無 |
| 英短 | `head__chubby_round`＋同加菲的耳、眼眶、身體、尾巴 | 耳、眼眶、身體、尾巴 | `head__chubby_round`（2 檔） |
| 曼赤肯 | `head__standard_round`、`ear_L／R__small_round`、`eye_socket_L／R__big_round`、`body_torso__short_legs`、`tail__long_straight` | 耳、眼眶 | 頭、身體、尾巴（6 檔） |
| 布偶 | `head__standard_round`、`ear_L／R__pointed_medium`、`eye_socket_L／R__big_round`、`body_torso__large_fluffy`、`tail__fluffy_plume` | 眼眶 | 頭、耳、身體、尾巴（10 檔） |
| 米克斯 | `head__standard_round`、`ear_L／R__pointed_medium`、`eye_socket_L／R__almond`、`body_torso__normal`、`tail__long_straight` | 無 | 全部（14 檔） |
| 緬因 | `head__square_muzzle`、`ear_L／R__tufted_large`、`eye_socket_L／R__almond`、`body_torso__giant_fluffy`、`tail__fluffy_plume` | 無 | 全部（14 檔） |

去除共用後缺 **28 檔**。

### 5.4 各品種花紋遮罩（依 24 色碼，不含手腳）

| 品種 | 色碼用到的花紋 | 需要的遮罩（推定檔名） | 已有（實際檔名） | 缺（U-7b 前置） |
| --- | --- | --- | --- | --- |
| 米克斯 | tabby（橘子、虎斑咪）、bicolor（黑糖）、calico（三花妹） | tabby：`head__standard_round`、`body_torso__normal`、`tail__long_straight` 的 `mask_tabby_mackerel`；bicolor：`head__standard_round`、`body_torso__normal` 的 `mask_bicolor_tuxedo`；calico：`head__standard_round`、`body_torso__normal`、`ear_L／R__pointed_medium`、`tail__long_straight` 的 `mask_calico_patch_a`＋`_b` | 無 | 15 檔 |
| 曼赤肯 | solid（短腿雪球）、bicolor（奶茶、藍莓）、calico（麻糬） | bicolor：`head__standard_round`、`body_torso__short_legs`；calico：`head__standard_round`、`body_torso__short_legs`、`ear_L／R__small_round`、`tail__long_straight` 的 patch_a＋b | 無 | 12 檔（其中 head 3 檔、tail 2 檔與米克斯共用；本品種獨有 7 檔） |
| 布偶 | colorpoint（海豹、焦糖、花捲）、bicolor（藍雙色） | colorpoint：`head__standard_round`、`ear_L／R__pointed_medium`、`tail__fluffy_plume` 的 `mask_colorpoint`；bicolor：`head__standard_round`、`body_torso__large_fluffy` | 無 | 6 檔（bicolor 頭與米克斯共用；獨有 5 檔） |
| 英短 | solid（藍胖）、tabby（銀漸層、金幣）、tortoiseshell（奶霜） | tabby：`head__chubby_round`、`body_torso__chubby`、`tail__short_bobtail`；tortoiseshell：`head__chubby_round`、`body_torso__chubby`、`ear_L／R__small_round`、`tail__short_bobtail` 的 `mask_calico_patch_b` | `body_torso__chubby__mask_tabby_mackerel.png`、`body_torso__chubby__mask_calico_patch_b.png` | 6 檔：`head__chubby_round__mask_tabby_mackerel.png`、`tail__short_bobtail__mask_tabby_mackerel.png`、`head__chubby_round__mask_calico_patch_b.png`、`ear_L__small_round__mask_calico_patch_b.png`、`ear_R__small_round__mask_calico_patch_b.png`、`tail__short_bobtail__mask_calico_patch_b.png` |
| 加菲 | tabby（奶油加菲）、tortoiseshell（玳瑁加菲）、colorpoint（布丁）、bicolor（芝麻） | tabby：`head__flat_face`、`body_torso__chubby`、`tail__short_bobtail`；tortoiseshell：`head__flat_face`、`body_torso__chubby`、`ear_L／R__small_round`、`tail__short_bobtail`；colorpoint：`head__flat_face`、`ear_L／R__small_round`、`tail__short_bobtail`；bicolor：`head__flat_face`、`body_torso__chubby` | `head__flat_face__mask_tabby_mackerel.png`、`body_torso__chubby__mask_tabby_mackerel.png`、`head__flat_face__mask_calico_patch_b.png`、`body_torso__chubby__mask_calico_patch_b.png`、`head__flat_face__mask_colorpoint.png`、`head__flat_face__mask_bicolor_tuxedo.png`、`body_torso__chubby__mask_bicolor_tuxedo.png` | 7 檔：`tail__short_bobtail__mask_tabby_mackerel.png`、`ear_L／ear_R__small_round__mask_calico_patch_b.png`、`tail__short_bobtail__mask_calico_patch_b.png`、`ear_L／ear_R__small_round__mask_colorpoint.png`、`tail__short_bobtail__mask_colorpoint.png`（tabby、tortie 尾巴與英短共用；ear patch_b 與英短共用） |
| 緬因 | tabby（大虎、楓糖）、solid（煙燻）、calico（花花） | tabby：`head__square_muzzle`、`body_torso__giant_fluffy`、`tail__fluffy_plume`；calico：同三部位＋`ear_L／R__tufted_large` 的 patch_a＋b | 無 | 13 檔 |

### 5.5 為了「色碼可擴充」與 D14（歷史前提）需補齊的部分

- D14（**歷史前提，2026-12-12 解除限制**）：原要求品種開放給玩家前須先補齊該品種色碼用到的全部花紋遮罩（5.2＋5.4），交 #165 產圖；現行已依 [Master PRD v2.1.33](../../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) §8.A.5 與 [ADR-007](../../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) §2.1 全面開放全部 42 隻預設父母可選，缺美術部位依 [ADR-006](../../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) §2.2 第 7 點（F-5）暫代顯示，`#165` 補圖持續推進但不阻擋父母選配。
- 為使日後新增色碼不需新圖（3.3 第 2 點），建議每品種的每個形狀變體補齊 5 種非稀有花紋（tabby、bicolor、colorpoint、calico、tortoiseshell）的全部遮罩；這也是子代會用到的（子代花紋由基因型決定，可能是任何一種）。此「補齊 5 種花紋」的範圍超過 5.4 的最小需求，是否一併交 #165 待 PO 於 #165 授權時決定（不屬本文件裁定項）。
- 子代另會用到：米克斯、曼赤肯長毛子代的 `tail__fluffy_plume`；曼赤肯 1/3 子代的 `body_torso__normal`（G9）；加菲 10% 子代的 `head__standard_round`（G10）。
- 英短、加菲長毛子代仍是短尾，長毛只表現在胸前蓬毛（`individual-genetics.ts:537-543`、`compositor.ts:592-595`）。
- D18 對美術零件的影響：**無**。布丁、豆花父母本身為短毛（`Ll`），但加菲的尾巴與身體零件本來就固定為 `short_bobtail`、`chubby`（2.2 第 4 點），沒有長毛專屬零件；布丁色碼子代長毛仍只用既有的胸前蓬毛，5.3、5.4 缺圖檔數不變。
- 星空遮罩 `mask_starry_rare` 目前只有 flat_face 頭與 chubby 身體。

---

## 6. 與第一版的相容性

1. **加菲一對完全保留、不改動**（D4）：`sys-exotic-m-cream-tabby`、`sys-exotic-f-tortoiseshell` 的 parentId、名字、外觀與基因型完全不變；這一對的子代推導結果不變。
2. **新增的 `sys-exotic-f-cream-tabby`（奶油加菲色碼的母，暫名布蕾）**是新 ID，不影響第一版引用。**【歷史裁定，2026-12-12 解除限制】** 原設計時第一版畫面只開放加菲那一對（見 [ADR-006](../../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) §2.2 第 5 點 F-2、第 9 點 U-7 歷史裁定標註）；現行正式規格已依 [Master PRD v2.1.33](../../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) §8.A.5 與 [ADR-007](../../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) §2.1 解除限制，Android／Web App 已於 `#212`（PR `#225`）全面開放全部 42 隻預設父母（18 公 × 24 母＝432 組配對）由執行期 Game Core `CORE-SIM` 選配。
3. **新增資料會連動的既有檔案（只列出，不在本任務修改；處理方式見第 8 節）：**
   - `fixture-core.v1.json` 記錄的 `preset-parents.v1.json` 雜湊會過期，需重新產生（K2，`fixture-core.test.ts:57-63`）；第一版那一胎的子代內容是否完全不變：**未驗證**（每胎只用被選中的兩隻父母，`individual-genetics.ts:492-571`，推定不變）。
   - `defaults-preset-parents.ts` 與 JSON 逐值一致的測試（K1，`preset-parents.test.ts:62-63`）。
   - Web、Android 寫死 14／12 的測試（K3）。
   - `tests/integration/game-engine-cli.test.ts:511`、`packages/game-core/test/game-engine.test.ts:164-168` 引用的橘子、三花妹不變。
4. 選父母清單從 14 隻增加到 42 隻，畫面是否要分頁或依品種分組屬 U-6a（`docs/decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md:38`）。

---

## 7. 已裁定事項

以下為 PO 2026-12-11 裁定（#199）的摘要；本文件正文已依裁定寫成定案內容。核准內容：D19 核准 24 色碼、42 隻名單與基因設計（含 D18 修正）作為正式設計；本節無待裁定項目。

| 編號 | PO 2026-12-11 裁定 | 本文件位置 |
| --- | --- | --- |
| D4 | 盤點＋增補：現有 14 隻不改；加菲一對 `sys-exotic-m-cream-tabby`、`sys-exotic-f-tortoiseshell` 完全不動；另增補新父母 | 1.2、6 |
| D5 | 帶白斑／顯性白色碼眼色填該基因型合法、非稀有任一值（不用異色瞳） | 2.2 第 3 點 |
| D6 | 現有 12 隻（加菲一對以外）都不調整 | 1.2 |
| D7 | 子代形狀層來源：本次以「父母形狀層＝品種預設」為資料約束；S1-04:186 與 `individual-genetics.ts:323-325` 的不一致**另開 Issue 處理** | 2.2 第 1 點、8.5 |
| D8 | 以「色碼」為設計單位：每色碼展開為公＋母各一（性聯 orange 依公母合法寫法），玳瑁／三花只有母；美術每品種一套、不分公母；色碼可擴充、新增不需改程式 | 2、3、8 |
| D9 | 初始色碼：每品種 4 色碼（共 24 色碼、展開 42 隻），不加選米克斯額外色碼 | 2.1、3 |
| D10 | 現有 14 個色碼缺的另一性別 12 筆全部補（現有 14 隻不改） | 3.2 |
| D11 | 同色碼公母**各取名**（不同名）；現有 14 隻名字不改 | 3.1 |
| D12 | 擴充機制 X1：沿用每隻一筆格式；#200 一次處理 K1（子選項 b）、K3、K4；之後新增色碼只改 JSON＋重新產生 fixture；測試與 fixture 修改須於 #200 授權明列 | 3.3、8 |
| D13 | #200 增加一致性測試（含色碼一致性：同色碼公母除 orange 外相同、三花／玳瑁只有母），不改驗證器 | 8.3 |
| D14 | 【歷史前提，已由 2026-12-12 `ADR-007` 全面開放 42 隻父母＋`ADR-006` F-5 暫代取代】原要求品種開放給玩家前須先補齊該品種色碼用到的全部花紋遮罩（交 #165 產圖）；現行 `#165` 補圖持續推進但不封鎖父母選配 | 5.5、8.4 |
| D15 | `#200` 一次寫入全部色碼（已於 PR `#206` 落地）；【歷史機制，已由 2026-12-12 `ADR-007` 全面開放 42 隻父母＋`ADR-006` F-5 暫代取代】原「美術補齊前畫面顯示『美術製作中』不可選」不再作為現行父母可選條件 | 8.1、8.4 |
| D16 | 接受現況：XXY 彩蛋名稱由 #201 文案說明「基因上是三花」；銀色抑制＋白斑以實作現況為準；兩項與 D7 併入另開的規格落差 Issue（#204），補 S1-04 文字 | 8.5 |
| D17 | 24 色碼、42 隻名單以**暫名**核准；名字之後可改（只改 `name`，parentId 不得改） | 3.1 |
| D18 | 布丁（`sys-exotic-m-seal-point`）、豆花（`sys-exotic-f-seal-point`）的 `coatLength` 由 `ll` 改為 `Ll`（短毛、帶長毛基因）；兩隻配對時子代 25% 長毛。英短金漸層用 `O`＋`I` 符合 S1-04:124，不改 | 2.3、3.1、3.2、3.5、4 |
| D19 | 核准本設計的基因設計（24 色碼、42 隻）；R2 授權：任務分支 `docs/issue-199-parents-colorway-design`，僅新增本文件，PRD 不動；流程：結構檢核→外部審查→PO 合併（依 D21 調整） | 全文 |
| D20 | 本文件登錄於 SPEC-01 索引（`docs/specs/SPEC-01-contracts-config-genetics/SPEC.md`）與文件網站導覽（`scripts/build-docs-site.mjs`） | — |
| D21 | 本文件之審查略過 Gemini 第一段內審，由 Codex CLI 單段外部審查後交 PO 合併 | — |

---

## 8. 交給 #200（U-7b）的實作要點

以下僅彙整 PO 已裁定事項對 #200 的要求；實際授權範圍（含測試與 fixture 的修改）須 PO 在 #200 授權中明列（D12）。

### 8.1 資料寫入（D8、D10、D11、D12、D15；已於 `#200` PR `#206` 完成寫入並於 `#212` PR `#225` 接入 Android／Web App `CORE-SIM`）

1. 在 `content/genetics/preset-parents.v1.json` **一次寫入全部色碼**（D15）：新增 28 筆（補缺 12＋新增 16），共 42 隻（18 公、24 母＝432 組配對），原 14 隻歷史基準一字不改（D4、D6、D11）；依 3.2 命名／展開規則與 3.1 總表的 parentId、暫名、`coatGenotype`（含 D18：布丁、豆花 `coatLength` 為 `Ll`）。（狀態：已於 `#200` PR `#206` 寫入並於 `#212` PR `#225` 正式接入 Android／Web App `CORE-SIM`。）
2. 每筆欄位只用現有欄位（H9），`sourceType: "system"`、`portraitAssetId: null`；色碼 ID 不寫入 JSON。
3. 全表須通過 `validatePresetParentsConfig`（H1～H7）。

### 8.2 K1、K3、K4、K2（D12）

| 項 | #200 要求 |
| --- | --- |
| K1-b | 內建備援清單（`defaults-preset-parents.ts`）**固定為現有 14 隻**；`preset-parents.test.ts` 改為「備援清單本身合法、且每一筆都與 JSON 同 `parentId` 那筆逐值相同」（子集逐值比對），不再要求整份相同；屬 config-loader 測試與備援語意變更 |
| K3 | Web（`view-model.test.ts`）與 Android（`view-model-drift.test.ts`）寫死 14／7 公 7 母／其餘 12 位的斷言，改為依資料計數（屬測試修改） |
| K4 | 美術母片清單：每品種補齊的遮罩加入 Android 靜態 `require` 清單（`parts-assets.ts`）；與 `#165` 美術補圖進度配合（註：原 D14／D15 缺圖鎖定機制已改為歷史，現行不因缺圖封鎖父母選配） |
| K2 | JSON 一改，用既有 fixture 產生器重新產生 `fixture-core.v1.json`（雜湊會變；第一版那一胎內容是否不變：未驗證，須重產後比對）；產生指令**未驗證** |

測試與 fixture 修改須於 #200 授權明列（D12）。

### 8.3 一致性測試（D13）

#200 新增一致性測試，**不改驗證器**：

1. 色碼一致性：以 parentId 後綴（`sys-<品種代碼>-<m|f>-<色碼代碼>` 的色碼代碼部分）分組（因 D11 公母不同名、色碼 ID 不入 JSON，不能用名字分組）；同色碼公母除 `orange` 外逐欄相同（9 個基因座、`irisPigment`、7 層外觀）。
2. `orange` 依性別合法（公 1 個、母 2 個）；雙色色碼（三花／玳瑁／`O/o`）只有母。
3. 外觀與基因型一致：`coatPattern`、`pupilColor`、`tail` 與基因型對應（驗證器目前不檢查，`preset-parents.ts:136-184`）；依 S1-04 §2.3～§2.5、2.2 規則。
4. 42 個 parentId 唯一且符合命名規則。

### 8.4 美術與開放時機（現行規則與 D14／D15 歷史機制對照）

> **現行規格（2026-12-12 起生效，已同步至 [Master PRD v2.1.33](../../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) §8.A.5 與 [ADR-007](../../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) §2.1）：**
> 1. **全部 42 隻預設父母（18 公 × 24 母＝432 組配對）全面開放可選**，已於 `#212`（PR `#225`）接入 Android／Web App（`CORE-SIM`）。
> 2. **缺美術部位採 F-5 暫代政策**（見 [ADR-006](../../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) §2.2 第 7 點）：以最接近的已繪製部位暫代顯示並標示「部分部位美術製作中（實際：XX）」，**不得因美術缺件過濾父母、鎖定合法配對或重抽 seed**。
> 3. `#165` 持續補齊 5.2～5.4 所列缺圖與花紋遮罩，不阻擋父母選配。

以下為 `#199`／`#200` 設計當時（2026-12-11）之**歷史前提與歷史機制**（僅保留追溯，**不得再作為現行實作依據**）：

1. ~~（歷史前提，D14）~~ 原規劃品種開放給玩家前須先補齊該品種色碼用到的全部花紋遮罩（5.2＋5.4；缺 28 檔形狀零件另列，5.3），交 #165 產圖。
2. ~~（歷史機制，D15）~~ 原規劃美術補齊前畫面顯示「美術製作中」且不可選；`#200` 當時不為此改畫面機制。
3. ~~（歷史裁定，F-2／U-7）~~ 原第一版畫面只開放加菲那一對（見 [ADR-006](../../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) §2.2 第 5、9 點歷史裁定標註，已於 2026-12-12 解除）。

### 8.5 規格落差：另案 Issue（不屬 #200）

D7、D16 的下列三項為**規格落差，「另案 Issue 處理」**，不在 #200 範圍，也不由本文件處理（規格落差 Issue 已開立：#204）：

| 項 | 內容 | 出處 |
| --- | --- | --- |
| D7 | 子代形狀層來源：S1-04:186 與 `individual-genetics.ts:323-325` 不一致；#200 資料以「父母形狀層＝品種預設」為約束 | S1-04:186；`individual-genetics.ts:323-325`（未重新驗證） |
| D16（XXY 彩蛋名稱） | XXY 彩蛋名稱只看白斑 `S`（S1-04:95），不看最終外觀；以 #201 文案說明「基因上是三花」；例：短腿雪球色碼與橘系／雙色色碼配對、布偶／加菲重點色配法的 XXY 公寶，名稱仍是「公三花／公玳瑁」 | S1-04:95；#201 |
| D16（銀色抑制＋白斑） | 銀色抑制＋白斑組合 S1-04:125-126 未定義，實作直接忽略白斑（`coat-phenotype.ts:261-262`）；緬因煙燻♂（黑煙，`Ii`）× 花花（`Ss`）約 1/4 子代同時帶 `I` 與 `S`；以實作現況為準 | S1-04:125-126 |
