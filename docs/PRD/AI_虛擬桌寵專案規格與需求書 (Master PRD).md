# 拾暖伴伴 (shinuan) AI 虛擬桌寵專案規格與需求書 (Master PRD v2.1.45)

**【版本資訊】** Master PRD v2.1.45（2027-01-02 規格增修，PO 2027-01-02 定版，承接 v2.1.44；自主行為補充規則，Issue #431，任務 SHINUAN-CAT-BEHAVIOR-01）
**【本次修訂重點（v2.1.44 → v2.1.45，依 PO 2026-12-31 裁定 D-CB-10、D-CB-11）】**

1. **生氣後不急著撒嬌（§8.B.5 第 5 點）：** 生氣結束後 `2～5` 分鐘內不主動撒嬌，越傲嬌隔越久（D-CB-10）。
2. **減少動態時散步也停（§8.B.1-B 第 (8) 點、§8.B.5 第 1 點、§8.D）：** 取代原本「維持正面走路」（D-CB-11）。
3. **自己回家玩球的時機（§8.B.5 第 7 點）：** 明列生氣、回應玩家、打盹、放下後站立與走路期間不判定；為第 1 點既有共通規則的說明，不是新規則。
4. **驗收（§8.E.10）：** 修訂 `TC-AUTO-04`、`TC-AUTO-07`、`TC-AUTO-10`。
5. **【核心規則聲明】** 程式已隨 PR #436 依上述規則完成，本次只補規格文字。**未更動**：需求衰退、商品效果、心情、健康、Recovery、積分與經濟、基因與小怪癖、各項機率、優先級順序、`schema_version = 2`。

**【歷次修訂 · v2.1.44】**
**【版本資訊】** Master PRD v2.1.44（2026-12-31 規格增修，PO 2026-12-31 定版，承接 v2.1.43；貓的自主行為，Issue #431，任務 SHINUAN-CAT-BEHAVIOR-01；§8.D 另含 Issue #418 的 PO 2026-12-31 裁定）
**【本次修訂重點（v2.1.43 → v2.1.44，PO 2026-12-31 依 D-CB-01～D-CB-08 裁定）】** 另含 Manager 訂定之補充規則。

1. **自主行為（§8.B.5，新增）：** 白天打盹、自己玩毛線球、主動撒嬌、偶爾不想理你、最愛的位置、在外面自己回家玩球、伸懶腰、理毛。
2. **待機規則（§8.B.1、§8.B.1-A）：** `cat_loaf`／`side_sleep` 由 `4～8` 秒改為 `20～60` 秒；同一動作不連續；跑完 `2` 分鐘內不再跑；吃完 `80%` 先躺下。
3. **小怪癖（§8.B.2、§3.3）：** `cursor_hunter`、`treat_lover`、`shy_observer` 開始有對應行為，可被揭露。
4. **動畫（§8.B.3）：** 新增 `AnimationId`：`nap`、`stretch`、`groom`。
5. **畫面（§8.D、§8.D.1）：** 狀態面板與貓咪日記點外面即關閉；日記按天收合，常做的小事每天合成一行。
6. **在外面生氣時丟玩具（§8.D）：** 貓留在外面，叫一聲生氣。
7. **驗收（§8.E.10）：** 新增 `TC-AUTO-01`～`TC-AUTO-12`；修訂 `TC-TRAIT-02`、`TC-DIARY-01`。
8. **【核心規則聲明】** 本次**改動**：待機的時長與抽樣、三種小怪癖的作用對象、日記的顯示方式。**未更動**：需求衰退、商品效果、貓碗與自己吃喝、心情、健康、Recovery、積分與經濟、基因與小怪癖的抽取機率、出門機率、玩具回應機率、夜間作息、優先級順序、`schema_version = 2`。

**【歷次修訂 · v2.1.43】**
**【版本資訊】** Master PRD v2.1.43（2026-12-31，承接 v2.1.42，Issue #423，SHINUAN-AUDIO-02，定版依據見 #425 的來源檔與核准紀錄）
**【本次修訂重點（v2.1.42 → v2.1.43）】** 新增第 12 章音訊製作與商用授權治理，§12.6–12.7 適用全庫。保留 #421 全部規格及驗收預期值，不變更遊戲數值、存檔或發布核准狀態。

**【歷次修訂 · v2.1.42】**
**【版本資訊】** Master PRD v2.1.42（2026-12-30 規格增修，**PO 2026-12-30 核准**（D-HL-21），承接 v2.1.41；少量多餐、體型、特徵發掘、貓咪日記、放養與首頁畫面，Issue #421，任務 SHINUAN-HOME-LIFE-01）
**【本次修訂重點（v2.1.41 → v2.1.42，PO 2026-12-30 依 D-HL-01～D-HL-20 裁定，D-HL-21 核准）】**另含 2026-12-30 Manager 訂定之補充規則。當地天氣（下雨、陰天）排在後面的批次，本版不做（D-HL-22）。

1. **少量多餐（§8.C.4、§8.B.4）：** 開始／停止門檻改為 `60／80`、`70／85`、`75／95`；放入碗當下只有到開始門檻才吃；出門的「餓了或渴了」條件同步調整。
2. **體型（§8.C.6）：** 依飼料熱量與陪玩累積，新增 `PetState.body` 與事件 `BodyLevelChanged`。
3. **玩球（§8.D）：** 毛線球一定滾；貓在外面或睡覺時也有機率回應；睡覺時一直被打擾會生氣（`SleepDisturbed`）。
4. **放養（§4.1、§8.B.4）：** 開著 App 時收起桌面的貓；放養中仍可切換貓門；回家停留改為隨機分鐘；桌面格線選擇存在裝置上。
5. **特徵發掘（§3.3）：** 剛領養只顯示最高的一項個性，其餘依日常行為揭露（`PetState.traitDays`、`TraitRevealed`）。
6. **貓咪日記與引導（§8.D.1、§8.D.2）。**
7. **畫面（§8.D）：** 窗外日夜依當地日出日落；啟動不顯示載入文字；領養命名時提前製作貓的圖；碗內食物與水變色、臭味線與「!」。
8. **驗收（§8.E.9）：** 新增 `TC-MEAL-*`、`TC-BODY-*`、`TC-BALL-*`、`TC-STAY-01`、`TC-TRAIT-*`、`TC-DIARY-01`、`TC-HOME-*`；修訂 `TC-BOWL-01`、`TC-BOWL-07`、`TC-DOOR-02`、`TC-DOOR-07`。
9. **【核心規則聲明】** 本次**改動**：自己吃喝的開始／停止門檻與放入碗當下的吃喝、出門的餓渴條件、回家後的停留時間、天生食性與小怪癖的揭露方式、玩具回應規則。**未更動**：需求衰退、商品效果、碗容量、新鮮度公式、健康與 Recovery、積分與經濟、基因與小怪癖機率、出門機率、作息、`schema_version = 2`。

**【前次修訂摘要（v2.1.40 → v2.1.41，PO 2026-12-29 依 D-LT-01、D-LT-02、D-LT-06～D-LT-09 裁定）】**

1. **如廁（§8.C.5）：** 貓依實際吃喝到的量累計，喝水後 `2` 小時尿尿、吃飯後 `8` 小時便便，離線照算。
2. **清理（§8.C.5、§8.D）：** 新增指令 `CleanLitterBox` 與事件 `LitterBoxUsed`、`LitterBoxCleaned`；首頁新增貓砂盆。超過 `24` 小時沒清只提示與改變貓的小動作。
3. **存檔與畫面契約（§5.2、§8.A.1、§8.E.1）：** 新增選填欄位 `PetState.litterBox` 與 `PetViewModel.litterBox`；`schema_version` 維持 `2`。新增 `TC-LITTER-01`～`TC-LITTER-10`（§8.E.8）。
4. **首頁選單（§8.D）：** 貓碗與貓砂盆的選單只留按鈕，不寫字；「倒掉換新」倒掉後立即補滿；空碗與髒了的貓砂盆上方顯示驚嘆號；已揭露的食性改在狀態面板顯示。
5. **玩具（§8.D）：** 玩家拿出玩具時，貓依天性、心情與機率決定要不要過來玩。
6. **【核心規則聲明】** 本次只**新增**貓砂盆功能與玩具的回應機率，並調整上述首頁畫面；**未更動**需求衰退、商品效果、貓碗與自己吃喝、心情、健康、Recovery、積分與經濟、基因與小怪癖機率、出門機率、作息、隨機數消耗順序、`schema_version = 2`，以及全部既有 `TC-*` 驗收值。

**【歷史修訂摘要（v2.1.39 → v2.1.40，PO 2026-12-29 依 D-UP-05、D-UP-12 裁定）】**

1. **命名前的提示（§8.C、§8.D）：** 不再提示「其餘兄弟姊妹將被其他玩家領養」，改為顯示這隻小貓的個性。放棄整胎重抽前的提示不變。
2. **【核心規則聲明】** 本次只改這一則提示；**未更動**任何數值、機率、領養名額、每日胎數、存檔格式，以及全部既有 `TC-*` 驗收值。

**【歷史修訂摘要（v2.1.38 → v2.1.39，PO 2026-12-28 依 Issue #405、D-RL-01～D-RL-09 裁定）】**

1. **放下後先走動（§8.B.1-C）：** 拖曳放下著地後先站、再走，`20,000 ms` 內不躺；夜間走一小段再回去睡。
2. **轉身改為原地（§8.B.1-B）：** 不再蓄力、小跳與蹲伏落地；起步轉身 `600 ms`、折返 `900 ms`。
3. **心情愛心與圖示呈現（§8.B.1、§8.B.1-A）：** 心情好的白天偶爾冒 ❤️；畫面一次只顯示一個狀態圖示，桌面圖示略透明且不擋觸控。
4. **出門（§8.B.4、§8.D）：** 出門機率為原合計機率的 2 倍；回家吃喝後、門沒鎖時約 `60` 秒再出門；領養完成提示可打開家門。
5. **【核心規則聲明】** 除第 4 點之出門機率（含 `TC-DOOR-01` 預期值）與 `TC-DOOR-04` 吃完後的行為外，**未更動**需求衰退、貓碗、積分、基因與小怪癖機率、健康保護、作息、`schema_version = 2`，以及 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12`、`TC-BOWL-01`～`TC-BOWL-07`、`TC-CARE-01`～`TC-CARE-03` 預期驗收值。

**【歷史修訂摘要（v2.1.37 → v2.1.38，PO 2026-12-26 依 Issue #292、D-292-59 裁定）】**

1. **側面走路與轉身（§8.B.1-B、§8.B.3）：** 移動演出由 3 項增為 6 項，新增 `turn_to_side`、`side_walk`、`turn_to_front` 與規則 (4)～(9)；不是 `AnimationId`，21 支不變。
2. **起步方向（§8.B.1-B 規則 (6)，M-292-16）：** 小幅改變起步方向：抽到的方向已無可走距離、而另一側可走時，直接朝另一側；亂數抽取次數與順序不變。
3. **【核心規則聲明】** 本次只**新增**移動演出（起步方向的調整見第 2 點）；**未更動**需求衰退、積分、基因、Health、存檔格式，以及全部既有 `TC-*` 驗收值。

**【歷史修訂摘要（v2.1.36 → v2.1.37，PO 2026-12-25 依 Issue #126 R-1、R-2、R-8 裁定）】**

1. **家門（§4.1、§8.B.4、§8.D）：** 新增「上鎖／沒上鎖」，預設上鎖。上鎖是只進不出的貓門：貓不能自己出去，但隨時能回家吃喝。
2. **貓自己出門（§8.B.4）：** 沒上鎖時，離開 App 後依個性機率與「突發奇想」機率決定，每 30 分鐘最多一次；深夜也可以出門。
3. **回家吃喝（§8.B.4）：** 放養中的貓結算到自己吃喝時回家吃；§8.C.4 的結算規則不變。
4. **【核心規則聲明】** 本次只**新增**上述規則、機率與選填存檔欄位 `homeDoor`；**未更動**既有需求衰退、貓碗、積分、基因與小怪癖機率及白名單、作息、健康保護、`schema_version = 2`，以及 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12`、`TC-BOWL-01`～`TC-BOWL-07`、`TC-CARE-01`～`TC-CARE-03` 預期驗收值。

**【歷史修訂摘要（v2.1.35 → v2.1.36，PO 2026-12-24 依 Issue #350、PR #359 審查結果裁定）】**

1. **自己吃喝計次（§3.2、§8.A.1）：** 存檔重新載入後，同一時間點仍只計 1 次；`selfFeedingStats` 新增選填的 `lastMealAt`、`lastDrinkAt`。
2. **滿碗判定（§8.C.3、§8.C.4）：** 同商品已滿且還新鮮（新鮮度 `>= 30`）時，先判定已滿、再檢查背包庫存；庫存為 `0` 時再放一次，仍視為當天已給。已不新鮮且庫存為 `0` 時不算。
3. **【核心規則聲明】** 除上述兩點外，**未更動**任何數值、公式、機率、積分、`schema_version = 2`，以及 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值。

**【歷史修訂摘要（v2.1.34 → v2.1.35，PO 2026-12-24 依 Issue #350、#126 R-3～R-7 裁定）】**

1. **貓碗與自己吃喝（§4.4、§8.C.4）：** 新增食物碗（3 份）與水碗（4 份）；碗裡有新鮮的食物或水時，貓依自己的食性吃喝，離線期間同樣結算。新增 `FillBowl`（放入）與 `EmptyBowl`（倒掉）指令。
2. **新鮮度（§8.C.4）：** 乾糧、零食與水 30 小時、濕食 8 小時降至 0；影響回復效果與心情，不直接影響健康。
3. **天生食性（§3.2）：** 每隻貓有食慾與愛喝水兩項天生傾向，決定何時開始與停止吃喝。
4. **連續照顧獎勵（§8.C.3）：** 每連續照顧滿 3 天給 60 積分。
5. **【核心規則聲明】** 本次**新增**第 1～4 點之規則與數值，以及選填存檔欄位；**未更動**既有需求衰退公式、`FeedPet`／`DrinkWater` 直接餵食效果、商品定價與效果、既有積分項目與每日上限、基因與小怪癖機率、健康 40 / 10 保護地板、Recovery 速率、`schema_version = 2`，以及 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值。

**【歷史修訂摘要（v2.1.33 → v2.1.34，PO 2026-12-23 依 `ADR-009` 與 Issue #263／#323／#325 裁定）】**

1. **互動動畫時長（§8.B.1）：** `pet` 由 3,000 ms 改為 1,500 ms；`eat`（`FeedPet`／`DrinkWater`）與 `play` 由 3,000 ms 改為 2,000 ms，對齊 App 實機節奏。
2. **動畫清單擴充（§8.B.1-A、§8.B.3）：** 新增 6 支 L1 正式 `AnimationId`：`belly_roll`、`run_chase`、`play_pose`、`drowsy`、`yawn`、`waking`；P1 由 7 支增為 13 支，總數 21 支。`jump_prep`／`jump_air`／`land_squash` 列為移動演出（L2／L3），不是 `AnimationId`。
3. **新增刺激與待機抽樣（§8.B.1-A）：** 雙擊頭部（`800 ms` 內第 2 下視為一次有效 `PetCat`，動畫為 `belly_roll`）；待機輪替依 `laziness`、`curiosity`、`affection` 人格權重抽樣；`yawn` 計時跨次 `cat_loaf` 累計。
4. **【核心規則聲明】** 除第 1 點之互動動畫持續時間外，本次修訂**未更動**任何遊戲數值、公式、基因機率、健康 40 / 10 保護地板、Recovery 速率、7 級商品定價與效果區間、每日積分上限、存檔 Schema（`schema_version = 2` 維持向後相容）或 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值；雙擊頭部沿用 `PetCat` 既有數值效果與每日上限，不新增數值。

**【歷史修訂摘要（v2.1.32 → v2.1.33，PO 2026-12-13 同步 `ADR-007` 與 Issue #212／#224 稽核收尾）】**

1. **同步執行期 Game Core（`CORE-SIM`）、全 42 隻預設父母開放與顯示色（§8.A.5、§11.2，對齊 `ADR-007` 與 `CATROOM-01` D1-Q1／D2-Q3）：** 解除第一版垂直切片僅開放一對加菲的限制，全數 42 隻預設父母（18 公 × 24 母＝432 組配對）改由執行期 Game Core（`CORE-SIM`）產生一胎；預設父母顯示色取自 `resolveCoatPhenotype(coatGenotype)` 主／副色，`lightnessDelta = saturationDelta = 0`（不套用 ±8% 微調）。
2. **同步 R1 每日 3 胎跨重啟本機持久化與 Android 單調時鐘防調快保護（§8.A.5、§8.D，對齊 `ADR-007` 與 `ADOPT-LIVE-01` D1～D4）：** 垂直切片本機持久化保存當日胎數與未領養胎（`activePendingLitter`），App 重啟不重算（Android `AsyncStorage`／Web `localStorage`）；Android 以單調時鐘偵測同一次開機 `drift > 3,600,000` ms（1 小時）並回傳 `CLOCK_FORWARD_JUMP`；開發測試模式與已知限制 L-1～L-4 詳見 `ADR-007`。
3. **釐清 §11.2 歷史 UI 定位：** 明註 `apps/local-sandbox` 之「皮克敏式 2D 換色選父母」僅為 Phase A 開發期可視化驗收工具，正式產品 UI 已依 `ADR-006` 改為候選貓房／產房（第一版垂直切片先採卡片版）。
4. **【核心規則零更動聲明】** 本次修訂**完全未更動**任何遊戲數值、公式、基因機率、健康 40 / 10 保護地板、Recovery 速率、7 級商品定價與效果區間、每日積分上限、存檔 Schema（`schema_version = 2` 維持向後相容）或 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值。

**【歷史修訂摘要（v2.1.31 → v2.1.32，PO 2026-12-11 同步 `ADR-006` 與 `SHINUAN-STRATEGY-01` 裁決）】**

1. **同步平台定位與 Phase B 交付／結案條件（§5.2、§7、§11.2，對齊已生效之 `ADR-006` S1／S2）：** 明載不另設 Windows 產品線（Windows 瀏覽器預覽僅用於驗證可帶至 Android 之垂直切片成果）；Phase B 採「先完成『選父母 → 生小貓』垂直切片與 Android 驗證，再推進 Android Kotlin 懸浮窗」順序；iOS（`WidgetKit`）排在最後執行（暫緩而非取消），**不阻擋 Phase B 結案**。
2. **同步選父母與挑小貓目標 UI 動線（§0、§3.1、§8.A.5、§8.D，對齊 `ADR-006` U-2／U-3／U-4／U-6）：** 取代原「皮克敏式選色球」，將正式目標流程更新為「爸爸／媽媽候選貓房 → 確認配對卡 → 產房（爸媽與一胎 3～5 隻小貓同房互動，點小貓開啟資訊卡領養）」；第一版垂直切片先採卡片版，候選貓房與產房於第一版驗收後接續實作；維持複用 7 層 2D 貓咪渲染器＋`colorParams` 動態著色原則。
3. **【核心規則零更動聲明】** 本次修訂**完全未更動**任何遊戲數值、公式、基因機率、健康 40 / 10 保護地板、Recovery 速率、7 級商品定價與效果區間、每日積分上限、存檔 Schema（`schema_version = 2` 維持向後相容）或 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值。

**【歷史修訂摘要（v2.1.30 → v2.1.31，PO 2026-11-27 針對外部獨立審計決議）】**

1. **同步 §7 Phase B 動畫引擎選型順序（對齊已核准之 `ADR-001`）：** PO 已於 Phase A 末期透過 `ADR-001` 正式提前選定 **Rive** 作為跨平台 2D 動畫引擎，§7 Phase B 調整為「以 Rive 實作單隻測試貓與 6 支 P0-B 動畫，並驗證三端消費同一份 `PetViewModel` 之一致性」。
2. **統一基因座數量口徑（§0、§3.1、§8.A.5、§11.2）：** 統一明定為 **8 個毛色基因座（1 性聯 `O/o` ＋ 7 常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`）＋ 1 個毛長基因座（`L/l`, `FGF5`）＝ 共 9 個孟德爾基因座**；`irisPigment: 0 | 1 | 2` 另屬多基因連續虹膜色素模型。
3. **【核心規則零更動聲明】** 本次修訂**完全未更動**任何遊戲數值、公式、基因機率、健康 40 / 10 保護地板、Recovery 速率、7 級商品定價與效果區間、每日積分上限或 `TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12` 預期驗收值。

**【歷史修訂摘要（v2.1.29 → v2.1.30，PO 2026-11-26 決議）】**

1. **個體父母繁育與真實貓咪毛色、毛長、眼色與鼻頭／肉球遺傳模型（§3.1、§8.A.5）：**
   - 新增系統內定父母貓設定契約（`content/genetics/preset-parents.v1.json`），採**資料驅動原則**（父母名字、隻數、花色與基因型由外部 JSON 動態維護，不寫死於規格；通用驗證確保 6 品種皆含公／母候選且內定公貓不含三花／玳瑁）。
   - 個體父母模式採用真實貓咪 **9 基因座孟德爾遺傳**（8 個毛色基因座：1 性聯 `O/o` ＋ 7 常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`，外加 1 個**毛長基因座 `L/l` (`FGF5`)** 連動長短尾蓬鬆度）、**真實貓咪眼色遺傳模型**（`W/-`、`cs/cs`、`S/-` 與完全對稱之多基因虹膜光譜 `irisPigment: 0 | 1 | 2`）、**確定性鼻頭顏色（`noseColor`）與肉球顏色（`pawPadColor`）**，以及骨架真實遺傳校正（雙曼赤肯採真實孟德爾 `2:1` 即 `2/3` 短腿／`1/3` 正常、禁止非短腿／非扁臉父母憑空變異出短腿或扁臉；折耳／麒麟尾／星空維持遊戲稀有驚喜）。同時 100% 保留既有純品種遺傳模式（`TC-01`、`TC-02` 零破壞）。
2. **一胎 3～5 隻小貓、子代性別與罕見公三花彩蛋（§8.A.5）：**
   - 每次配對生出一胎 **3～5 隻**同胎小貓（3 隻 `30%`／4 隻 `40%`／5 隻 `30%`），每隻獨立採 **`50%` 公／`50%` 母**。
   - 採 **E1 彩蛋規則**：三花／玳瑁母貓（`O/o`）生出之正常公貓自然拆色為 50% 橘系／50% 非橘系；具雙色基因條件之公貓以 **`2%`** 機率觸發罕見 XXY 招財公三花／公玳瑁彩蛋，觸發時於 UI 明確祝賀玩家抽到幸運彩蛋。
3. **小怪癖領養神秘感（§3.2、§8.A.1、§8.A.5）：**
   - 領養預覽階段僅提示「有／無隱藏小怪癖（`hasHiddenQuirks`）」，**不提示數量、不揭露名稱與效果**，新增 `discoveredQuirks` 供玩家於日後陪伴互動逐步發現。
4. **R1 防短時間盲抽與帳號總免費擁有上限（§8.A.5、§8.D）：**
   - 採 **R1 方案**：每個本地日曆日最多免費繁育 **3 胎**（受既有本地日期與防時鐘回撥規則保護）；放棄本胎換下一胎或領養剩餘兄弟姊妹前提示「**此胎貓咪將由其他玩家領養**」以喚醒珍視感；用完第 3 胎時保留第 3 胎供玩家完成領養不卡死新手。
   - 領養名額改以**帳號總擁有免費貓咪數**控管（`AdoptionSlotPolicy.maxFreeOwnedPets`，MVP 預設 `1`，架構支援設定為 `n` 並預留 `purchasedExtraPetSlots` 供未來付費多領養）。
5. **皮克敏式 2D 圖層即時換色選父母與公益／聯名來源預留（§8.A.5、§8.D）：**
   - 父母挑選介面直接複用全專案唯一 7 層 2D 貓咪渲染器與 `colorParams` 動態著色（選品種＋點色球即時換裝），無須繪製獨立父母寫真立繪；暫緩商業貓舍合作，父母資料來源預留零爭議 `sourceType: "system" | "influencer_ip" | "rescue_shelter"`（網紅貓 IP 與動保中途待領養真貓免費公益合作）。
6. **新增 `TC-10` 驗收劇本與 Phase A 增量規格 `SHINUAN-S1-04`（§8.E.2、§11.2）。**

**【核心規則保留聲明】** 本次修訂**完全未更動**既有純品種遺傳規則、TimeEngine 步進與精確交點公式、MoodHealthPenalty 公式、Recovery 速率與狀態機、Health 40 / 10 保護規則、商品定價級距上限表與 `TC-01`～`TC-09`、`TC-MH-01`～`TC-MH-12` 預期驗收結果。

---

# 0. 核心術語表 (Glossary)

為確保產品、美術與雙平台工程實作命名完全一致，全專案統一採用以下標準術語：

- **Pet / PetState：** 玩家目前養成的單一寵物實體及其所有持續性資料（外觀、需求、性格、記憶、背包、積分）。
- **GameState：** 整個遊戲的完整存檔狀態封裝（含 `schemaVersion`、`pet` 與 `dailyLimits`）。
- **Genetics (PetGenetics)：** 寵物誕生時永久鎖定的遺傳資料（含 `seed`、PRNG 版本、規則版本與最終 `Appearance`）。
- **Appearance (PetAppearance)：** 經相容性驗證後的最終七大外觀圖層組合與色彩參數（`colorParams`），為畫面渲染的唯一依據。
- **BasePersonality：** 寵物長期基礎人格數值（親人、慵懶、傲嬌、好奇，範圍 `0~100`），由品種天性與帶時間衰減的行為統計構成。
- **Quirk (QuirkModifiers)：** 小怪癖修正因子（每隻貓最多 2 個），以明確的加法或乘法係數微調特定行為機率，不改變 `BasePersonality`、需求、健康或經濟數值。
- **FeedingTraits（天生食性）：** 每隻貓的食慾 `appetite` 與愛喝水 `thirst`，各為 `low`／`normal`／`high`，只決定貓何時自己開始與停止吃喝（§3.2、§8.C.4）。
- **Bowl（貓碗）：** 家中的食物碗與水碗，記錄商品、剩餘份數與放入時間；新鮮度由放入時間推算（§8.C.4）。
- **HomeDoor（家門）：** 決定貓能不能自己從家裡出門到手機桌面；上鎖只擋出門，不擋回家（§8.B.4）。
- **LitterBox（貓砂盆）：** 家中讓貓如廁的地方，記錄尿尿與便便次數、變髒的時間，以及尚未排出的累計量（§8.C.5，v2.1.41）。
- **Body（體型）：** 依飼料熱量與陪玩累積的體脂熱量與體型等級 `0`／`1`／`2`（§8.C.6，v2.1.42）。
- **TraitDays（特徵發掘紀錄）：** 每項特徵看到相關行為的本地日期，滿 3 天即揭露（§3.3，v2.1.42）。
- **AutonomousBehavior（自主行為）：** 貓醒著且沒有較高優先級行為時自己做的事，如打盹、撒嬌、理毛（§8.B.5，v2.1.44）。
- **CatDiary（貓咪日記）：** 存在裝置上、不屬貓存檔的近期事件紀錄（§8.D.1，v2.1.42）。
- **CurrentState：** 寵物當下的生理與情緒即時數值（`hunger`、`hydration`、`mood`、`health`）與作息狀態。
- **BehaviorDecision：** `BehaviorEngine` 輸出的完整行為決策物件（含 `animationId`、`tailState`、`iconIds`、`soundId`、`durationMs`、`interruptible`、`cooldownMs`）。
- **PetViewModel：** Game Core 轉出的跨平台統一呈現資料契約，供本機可視化測試看板、React Native UI、Android 懸浮窗與 iOS Widget 唯讀渲染。
- **Renderer (PlatformRenderer)：** 各平台原生或跨平台呈現層（Local Sandbox / Kotlin Overlay / SwiftUI Widget / React Native），負責播放動畫與處理平台物理限制，不參與遊戲規則計算。
- **Clock：** 外部注入的時間與時區來源介面（`{ now(): number; getTimezoneOffsetMinutes(): number }`），嚴禁在 Game Core 內直接呼叫 `Date.now()` 或依賴執行環境系統時區。
- **RandomGenerator：** 外部注入的確定性偽隨機數產生器介面（`next(): number`，回傳 `[0, 1)`），確保固定 `seed` 可完全重現結果。
- **SimulationStep：** `TimeEngine` 一般模擬的最大基礎分段步長（Max Simulation Step），預設為 0.25 小時（15 分鐘），非唯一結算單位；遇日夜時段邊界、門檻交點、`GameCommand` 與 Care Pause 啟用／解除時執行精確交點切割（Exact Boundary / Threshold Crossing Split）。
- **PeriodFactor：** 日夜時段衰退係數（本地日間 `07:00~23:00` 為 `1.0`，夜間 `23:00~07:00` 為 `0.3`）。
- **RecoveryState：** 健康救援狀態機狀態枚舉（`NORMAL`、`CRITICAL`、`RECOVERY_BOOST`、`NATURAL_RECOVERY`）。
- **RecoveryBoostAccumulatedHours：** 當前救援週期內實際滿足條件並累計的加速恢復時數（上限 `2.0` 小時）。
- **CarePause：** 照護暫停保護模式，開啟期間停止需求衰退與健康扣減，解除時不進行離線補算。
- **MoodHealthPenalty：** 獨立的低心情健康扣減計算器（Mood `20~39` 時，`below40Hours` 精確跨越 `72.0` 小時後〔嚴格 `> 72.0`〕，從該交點之後的時間區段開始套用 `-0.05/hr`；Mood `0~19` 時，`below20Hours` 精確跨越 `48.0` 小時後〔嚴格 `> 48.0`〕，從該交點之後的時間區段開始套用 `-0.1/hr` 取代 `-0.05/hr` 不疊加，若 `below20Hours <= 48.0` 且 `below40Hours > 72.0` 則仍承接維持 `-0.05/hr`，其餘為 `0/hr`；全程受 `Health >= 40` 安全地板保護）。
- **LowMoodDuration：** 記錄寵物連續處於低心情區間的累積小時數物件 `{ below40Hours: number; below20Hours: number }`（`below40Hours` 累計 `Mood < 40` 的連續小時數，`below20Hours` 累計 `Mood < 20` 的連續小時數），隨存檔持久化並在 `Mood >= 40` 時立即歸零。
- **RecoveryMultiplier：** `NATURAL_RECOVERY` 階段依據 Mood 區間套用的分級恢復速度倍率（`Mood >= 70` 為 `+2.5/hr`、`Mood 40~69` 為 `+1.25/hr`、`Mood < 40` 暫停）。
- **TraitPool：** 各基礎品種在七大外觀圖層上的預設候選特徵池與權重配置。
- **CompatibilityRule：** 七大外觀圖層之間的確定性衝突替換與終極回退驗證規則。
- **GeneticsVersion / PRNGAlgorithmVersion：** 遺傳邏輯與偽隨機數演算法版本號，用於確保舊貓外觀永久不變。
- **DailyLimits：** 依裝置本地日期 `YYYY-MM-DD` 記錄的當日領取上限與已探索商品清單。
- **GameCommand / GameEvent：** 外部輸入至 `GameEngine` 的操作指令與引擎輸出的不可變事實事件。
- **Cooldown：** 行為或提醒觸發後的冷卻時間（ms），期間不重複觸發同類事件。
- **Deterministic Test / Statistical Test：** 固定單一 `seed` 的確定性單元測試，以及使用獨立固定 `seed` 序列（1,000 組）驗證機率分布的統計測試。
- **PresetParentCat（系統內定父母貓）：** 定義於外部設定檔 `content/genetics/preset-parents.v1.json` 之具體公／母貓候選個體（含品種、性別、外觀圖層與 9 基因座 `CoatGenotype`〔8 毛色＋1 毛長〕及 `irisPigment`），採資料驅動隨時可調整，用於個體父母選配繁育流程（目標介面採「爸爸／媽媽候選貓房」，詳見 §8.A.5、§8.D 與 `ADR-006`）。
- **CoatGenotype（毛色與毛長基因型）：** 依據真實貓咪遺傳學建立之 **9 個孟德爾基因座**（8 個毛色基因座：1 性聯 `O/o` ＋ 7 常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`；外加 1 個毛長基因座 `L/l`，`FGF5`）與獨立之多基因底層虹膜黑色素等級（`irisPigment: 0 | 1 | 2`），於個體父母模式下計算子代毛色、毛長、眼色、鼻頭與肉球顏色。
- **Litter（同胎小貓）：** 單次個體父母配對誕生之 3～5 隻獨立子代清單（3 隻 `30%`／4 隻 `40%`／5 隻 `30%`），每隻各自派生獨立 `seed`、性別與隱藏小怪癖。
- **AdoptionSlotPolicy（帳號領養名額政策）：** 以玩家帳號總擁有貓咪數為單位控管免費領養上限（`maxFreeOwnedPets`，MVP 預設 `1`，架構支援設定為 `n`）與未來付費擴充名額（`purchasedExtraPetSlots`）。
- **GeneticsEasterEgg（遺傳彩蛋）：** 個體父母繁育時觸發之極低機率真實生物學彩蛋（如 XXY 招財公三花 `rare_male_calico` 與公玳瑁 `rare_male_tortoiseshell`），觸發時於 UI 明確祝賀提示玩家。

---

# 1. 專案概述：這是一款什麼樣的產品？ (Elevator Pitch)

**【一句話產品介紹】**  
這是一款讓虛擬寵物「活」在你手機螢幕最上層的陪伴型 App。不需要刻意打開遊戲，當你在滑 LINE、看 YouTube 甚至看盤時，一隻專屬於你的虛擬貓咪會直接在螢幕邊緣走動、睡覺、陪伴著你。

**【核心產品承諾（無壓力陪伴底線）】**  
本產品不設寵物死亡機制、不因玩家長期未開啟 App 而永久失去寵物、不設不可逆的健康傷害。健康值設有保護下限（最低降至 `10`），任何低健康狀態皆可透過免費基礎照護或救援模式恢復，並提供無懲罰的「照護暫停模式 (Care Pause)」。

**【寫給首次閱讀本企劃的人：我們解決了什麼問題？】**

- **對一般大眾 (User)：** 解決了「想養寵物但環境不允許」或「渴望日常陪伴」的痛點。這不是一款需要死板打卡的手遊，而是透過連動手機真實的時間與電量等環境資訊（MVP 階段先提供時間與電量情境；計步器與戶外散步列為 Phase E 後續擴充，MVP 階段不申請計步器權限），讓你感覺手機裡真的住著一隻有情緒的貓咪。
- **對贊助廠商 (Brand)：** 解決了「寵物廣告轉換率低、惹人厭」的痛點。我們將真實的貓砂、主食罐置入遊戲商店中，玩家在選購飼料時自然閱讀真實成分與營養介紹，廠商付費取得「被精準受眾看見的機會」，實現零反感的**內容型原生廣告 (Native Advertising)** 與導購平台 (B2B2C)。

**【技術與發展藍圖】**  
採用「平台解耦」與「離線優先」架構，以純 TypeScript 打造跨平台遊戲核心（Game Core），先於 Windows 本機完成核心規則驗證、自動化測試與可視化測試看板驗收，再分別透過原生適配器（Adapter）落地於 Android 全域懸浮窗與 iOS 桌面 Widget / App 內互動。初期依賴 2D 肢體動畫與腳本狀態機以零伺服器成本驗證市場；專案的終極目標，是在商業模式與核心玩法驗證成功後，於未來階段接入 LLM（大型語言模型）賦予貓咪深度對話能力（LLM 僅負責語言與情境表達，絕不直接修改核心數值或跳過 Game Core 規則）。

---

# 2. 商業模式深度解析 (內容型原生廣告與 O2O 導購)

有別於傳統手遊強迫觀看無關廣告或用數值懲罰逼迫課金，本專案的核心是「將商業產品化為遊戲商店的真實內容」，讓選擇權完全回歸玩家。

## 2.1 無反感原生廣告的五大核心原則

1. **商品是選擇，不是強迫（免費照護保障）：** 玩家可自由使用基礎免費食物與飲水，足以持續維持貓咪健康與基本需求，絕不會因為沒買合作品牌商品而導致貓咪生病或受到不可逆懲罰。每日一次登入的標準免費照護量（3 份免費乾糧 + 4 份免費飲水 + 3 次互動），必須足以讓寵物在長期正常照護情境下維持基本健康，不得要求玩家透過付費商品、觀看廣告或提高登入頻率，才能避免寵物健康持續惡化。
2. **廣告與一般商品並存：** 商店內同時提供一般遊戲道具與合作廠商商品，合作商品清楚標示「品牌合作 / 贊助內容」，維持畫面清爽。
3. **商品介紹具備真實知識價值：** 點進飼料可查看真實品牌、原料成分、蛋白質／脂肪／水分營養分析、適用對象、資料來源及資料更新日期；MVP 階段之模擬商品須於 UI 明確標示「測試商品／模擬資料」。
4. **品牌公平與平衡原則：** 品牌合作商品不得因贊助關係取得額外數值加成。所有商品的遊戲回復效果均依固定的遊戲平衡公式配置（例如主食罐補水高、乾糧飽食高、零食心情高），廠商購買的是「品牌曝光與虛擬櫃位」，贊助費不得直接影響商品數值。MVP 階段不採用自動數值公式，而是採「預先定義之品類定價級距上限區間（見 §8.C.2）＋ PO 核准之固定商品效果白名單（`food-catalog.v1.json`）」；同一級距內允許依真實營養特性於合法區間內微調，但價格級距上限為硬性天花板，不得跨級突破，且一般商品與品牌合作商品一律適用同一張級距表，嚴禁以品牌合作身分、贊助金額或曝光合約作為效果參數。
5. **自然探索不干擾：** 僅在玩家主動進入商店挑選商品時才呈現完整品牌介紹，不彈出干擾性蓋版廣告，亦不設計逼迫刷廣告的機制。

## 2.2 商業假設與變現路徑 (商業驗證指標)

1. **核心市場假設 (Hypothesis) 與驗證指標：**
   - 假設 1「無法養貓者需要桌寵陪伴」➔ 驗證指標：Beta 訪談與 7 日／30 日留存率。
   - 假設 2「飼主願意閱讀成分分析且不排斥品牌商品」➔ 驗證指標：商店進入率、詳情頁停留時間與退出率。
2. **使用者 ➔ 產品 ➔ 利潤轉換路徑（列為未驗證商業模型，Phase D 後逐步驗證）：**
   - **路徑 1：品牌櫃位曝光與知識探索 (CPA / 櫃位贊助費)：** 廠商提供經審核的商品圖文與營養成分上架虛擬櫃位（未來支援透過第三方 API／CSV 批次匯入自助維護商品資訊，並經拾暖級距白名單審核後發佈），支付櫃位曝光費或有效探索費（同帳號同商品不重複計費）。
   - **路徑 2：實體導購分潤 (CPS)：** 遊戲內提供專屬折扣碼與電商連結，依實際成交金額抽取 10%～20% 分潤（後續商業驗證階段串接歸因追蹤）。
   - **路徑 3：去識別化統計洞察 (隱私優先)：** 僅在使用者明確同意下收集不可識別個人的匿名問卷統計，以彙總研究報告形式提供合作品牌；嚴禁出售個別使用者行為軌跡、定位紀錄或可識別資訊。

## 2.3 遊戲內可納入的實體產品類別清單

1. **主食與副食品 (核心消耗品)：** 頂級乾糧、無穀主食罐（如陪心、皇家、希爾斯）、凍乾肉餅、機能性副食罐、貓草／貓薄荷。
2. **保健醫療食品 (日常保養對應)：** 腸胃益生菌、排毛粉、泌尿道保健液、關節保養錠、維生素 B 群、體外驅蟲滴劑。
3. **生活用品 (設備升級)：** 豆腐砂／礦砂（對應鏟屎任務）、陶瓷護頸食盆、恆溫貓窩、貓抓板、寵物推車／外出背包。
4. **互動玩具 (耐久度消耗)：** 貓草魚、電動逗貓球、智慧雷射筆。

*（註：MVP Phase D 初期商品目錄僅開放「主食與副食品」及「零食」類別；保健醫療食品、生活用品與互動玩具列為 Phase E 後續擴充，暫不納入 MVP 實作。）*

---

# 3. 遺傳外觀與三層性格模型

## 3.1 品種特徵傳承與外觀生成機制 (Trait Inheritance System)

為了讓每位玩家擁有獨一無二的專屬貓咪，並確保跨平台與版本更新後的外觀穩定性，採用「品種初始特徵池 + 獨立圖層抽選 + 相容性驗證」機制：

1. **父母品種選擇：** 玩家從 6 大基礎品種（米克斯 `domestic`、曼赤肯 `munchkin`、布偶 `ragdoll`、英短 `british_shorthair`、異國短／長毛 `exotic`、緬因 `maine_coon`）中挑選父與母。品種提供初始特徵池（Trait Pool）與基礎性格傾向，而非直接寫死最終外觀。
2. **七大外觀圖層拆解：** 貓咪外觀拆解為「頭型 (`head`)、耳朵形狀 (`ears`)、眼睛形狀 (`eyes`)、瞳孔顏色 (`pupilColor`)、花色斑紋 (`coatPattern`)、尾巴長度 (`tail`)、體型 (`body`)」7 大圖層。
3. **每圖層獨立抽選法則（依配對類型區分權重）：** 每個未由步驟 1 特殊骨架規則鎖定的圖層作為獨立抽選單位：
   - **第一階段來源抽選：**
     - **雙親同種純種品種貓**（`fatherBreed === motherBreed && fatherBreed !== "domestic"`）：**90%** 繼承該品種預設特徵（父系 45% + 母系 45%；若該圖層特徵池有多個候選值，則依池內權重再抽一次）、**10%** 進入變異路徑。
     - **米克斯 ＋ 純種品種貓**（一方為 `domestic`，另一方為非 `domestic`，不論米克斯為父或母）：米克斯佔 **30%**、品種貓佔 **50%**、**20%** 進入變異路徑。
     - **其他配對**（不同純種品種貓跨配，或雙親皆為米克斯 `domestic + domestic`）：**40%** 繼承父方品種預設特徵、**40%** 繼承母方品種預設特徵、**20%** 進入變異路徑。
   - **第二階段變異路徑：**
     - 設有稀有突變之 4 個圖層（`ears`、`pupilColor`、`coatPattern`、`tail`）：變異路徑內 **75%** 從該圖層合法通用特徵白名單等權重隨機重組、**25%** 觸發該圖層之稀有突變（折耳、異色瞳、星空斑紋、麒麟尾）。於 20% 變異路徑下，每層稀有突變機率為 `5%`（單隻貓至少出現一種稀有突變之機率為 `1 - (1 - 0.05)^4 ≈ 18.55%`）；於雙親同種純種品種貓 10% 變異路徑下，每層稀有突變機率為 `2.5%`（至少一種機率 `1 - (1 - 0.025)^4 ≈ 9.63%`）。允許同時出現多種稀有突變。
     - 無稀有突變之 3 個圖層（`head`、`eyes`、`body`）：變異路徑 **100%** 從該圖層合法通用特徵白名單等權重隨機重組。
   - 若父母在某圖層特徵相同，父系與母系抽選結果均視為該特徵，機率不合併至突變池，變異仍依上述該配對類型之獨立機率抽選。
4. **Seed 與版本永久鎖定規範：**
   - `seed` 僅用於生成初始遺傳結果，不作為既有寵物外觀的唯一保存依據。
   - 每隻寵物生成後，必須永久保存完整的最終 `appearance`（含 `colorParams`）、`geneticsVersion`、`prngAlgorithmVersion` 與 `rulesVersion`。
   - **任何後續 Genetics、PRNG、Trait Pool 或 Compatibility Rule 更新，均不得重新生成或覆寫既有寵物的外觀。**
5. **GrowthStage MVP 規範：** MVP 初期不實作實際年齡成長與外觀變化。`ageInDays` 僅作為遊戲累計天數資料預留，不影響外觀、動畫、健康或人格數值；`growthStage` 初期固定為 `"adult"`，保留未來版本擴充。
6. **個體父母選配與一胎 3～5 隻領養模式（v2.1.30 增量，與上述純品種模式雙軌並存）：** 正式領養動線支援玩家由 `preset-parents.v1.json` 挑選具體公貓（爸爸）與母貓（媽媽），以 7 層 2D 貓咪渲染器動態著色呈現父母與子代（目標 UI 採「候選貓房 → 確認配對 → 產房」，見 §8.D 與 `ADR-006`），並一次誕生 **3～5 隻**同胎小貓；毛色與毛長採用真實貓咪 9 基因座孟德爾遺傳公式（8 毛色＋1 毛長，詳見 §8.A.5），同時 100% 保留原有純品種模式以確保 `TC-01`、`TC-02` 零破壞。

## 3.2 三層行為決策模型 (Behavior Decision Model)

為避免「永久人格」與「暫時生理狀態」混淆，性格與行為拆分為三層獨立架構：

- **第一層：基礎人格 (BasePersonality)：** 由品種天性基準 `breedBase`（權重 60%）與長期後天養成記憶（權重 40%）構成，決定 `affection`（親人）、`laziness`（慵懶）、`tsundere`（傲嬌）與 `curiosity`（好奇）（範圍 `0~100`）。
  - **跨品種天性基準 `breedBase` 計算規則：**
    - 同品種雙親：`breedBase = parentBase`。
    - 米克斯（`domestic`）＋純種品種貓（不論米克斯為父或母）：`breedBase = Math.round(domesticBase * 0.3 + purebredBase * 0.7)`。
    - 其他跨品種（兩方皆不同純種品種貓）：`breedBase = Math.round((fatherBase + motherBase) / 2)`。
  - **後天養成記憶計算公式（四維度獨立程式級數學定義）：** 統計視窗固定為「過去 30 日滾動視窗」（`recent7Days` 為最近 7 日，`prior23Days` 為第 8～30 日）。若某維度在過去 30 日滾動視窗內之有效互動次數為 0（無有效歷史資料），則該維度之記憶分數直接設為該品種天性基準 `memoryScore = breedBase`（使 `finalPersonality = round(breedBase * 0.6 + breedBase * 0.4) = breedBase`，精確回歸品種天性基準）；唯有當過去 30 日內存在有效互動紀錄時，才套用以下加權與線性插值公式：
    - **親人度 (`affection`)：** 有效行為為「有效摸頭（目標 21 次／7 日，權重 60%）」與「餵食主食罐（目標 7 次／7 日，權重 40%）」。`r7 = min(1, (pets7d / 21) * 0.6 + (wetFood7d / 7) * 0.4)`，`r23 = min(1, (pets23d / 69) * 0.6 + (wetFood23d / 23) * 0.4)`，`affectionMemoryScore = (r7 * 0.7 + r23 * 0.3) * 100`，`finalAffection = round(breedAffection * 0.6 + affectionMemoryScore * 0.4)`。
    - **好奇心 (`curiosity`)：** 有效行為為「有效玩耍（目標 14 次／7 日）」。`r7 = min(1, plays7d / 14)`，`r23 = min(1, plays23d / 46)`，`curiosityMemoryScore = (r7 * 0.7 + r23 * 0.3) * 100`，`finalCuriosity = round(breedCuriosity * 0.6 + curiosityMemoryScore * 0.4)`。
    - **慵懶度 (`laziness`)：** 依據 7 日總互動次數（摸頭 + 玩耍 + 餵食）線性插值：`interactions7d <= 3` 時 `lazinessMemoryScore = 100`；`interactions7d >= 14` 時 `lazinessMemoryScore = 20`；介於 `3 ~ 14` 之間採線性插值 `100 - ((interactions7d - 3) / 11) * 80`，`finalLaziness = round(breedLaziness * 0.6 + lazinessMemoryScore * 0.4)`。
    - **傲嬌度 (`tsundere`)：** 結合「高級罐頭／零食餵食（目標 7 次／7 日，降低傲嬌）」與「冷落懲罰（7 日總互動 `< 3` 次時升至 90）」：當 `interactions7d < 3` 時 `tsundereMemoryScore = 90`；否則 `treatRatio = min(1, premiumFood7d / 7)`，`tsundereMemoryScore = 60 - treatRatio * 50`（即滿標時降至 10），`finalTsundere = round(breedTsundere * 0.6 + tsundereMemoryScore * 0.4)`。
- **第二層：小怪癖修正 (QuirkModifiers)：** 每隻貓最多擁有 2 個小怪癖，採用明確的修飾型別微調行為觸發機率，絕不改變 `BasePersonality`、需求、健康或經濟數值：
  - `additiveProbabilityModifier`：加法百分點修正（如 `+0.30` 代表機率直接加 30 個百分點）。
  - `multiplicativeWeightModifier`：乘法權重修正（如 `1.3` 代表原始權重乘以 1.3 倍）。
  - 多個 Quirk 同時作用於同一行為時，先套用加法修正再套用乘法修正，最終機率嚴格限制（Clamp）於 `[0.05, 0.95]` 區間。
  - **Phase A MVP 白名單（共 4 款）與誕生抽取順序：** 領養生成時，**排在七大外觀圖層與 `colorParams` 微調全部完成之後**，才使用同一 `RandomGenerator` 獨立抽出小怪癖（確保不影響 `TC-01` 外觀）；數量機率固定為 `50%` 無怪癖（0 個）、`35%` 抽 1 個、`15%` 抽 2 個（不重複，自白名單等權重抽選）。詳細清單見 §8.B.2。
  - **領養預覽神秘感規範（v2.1.30）：** 為保留養貓驚喜感，領養預覽介面**僅提示「有／無隱藏小怪癖（`hasHiddenQuirks: boolean`）」，絕不顯示怪癖數量、名稱或效果**；實際 `quirks` 於領養確認後寫入存檔，並以 `discoveredQuirks`（初始為空陣列 `[]`）隨日後互動逐步揭露（v2.1.42 起依 §3.3）。
- **天生食性 (FeedingTraits，v2.1.35 新增，獨立於上述三層)：** `appetite`（食慾）與 `thirst`（愛喝水）各為 `low`／`normal`／`high`，機率 `25%`／`50%`／`25%`，彼此獨立。
  - 分別以 `${seed}:appetite:v1`、`${seed}:thirst:v1` 經 FNV-1a 32-bit 雜湊初始化獨立的 `mulberry32-v1`，各抽 1 次 `r`：`r < 0.25` 為 `low`、`0.25 <= r < 0.75` 為 `normal`、`r >= 0.75` 為 `high`。**不得消耗**遺傳與小怪癖的亂數序列；不寫入存檔，既有寵物以同一方式推導。
  - 不改變外觀、`BasePersonality`、需求衰退、商品效果或健康公式。門檻見 §8.C.4。
  - 領養預覽與剛領養時不顯示；依 §3.3 揭露（v2.1.42 起取代原本累計 3 次；既有存檔已揭露者維持揭露）。`selfFeedingStats` 的計次方式不變：同一時間點連續吃喝多份算 1 次；放入碗當下吃喝的也算，與接著續吃的合計 1 次；存檔重新載入後仍適用。
- **第三層：即時狀態調節 (CurrentStateModifier)：** 飢餓、水分、心情、健康與作息時段作為即時條件輸入 `BehaviorEngine`，影響當下動作選擇，絕不反向永久修改 `BasePersonality`。

## 3.3 特徵發掘（v2.1.42 新增）

1. **剛領養：** 命名畫面與剛領養時，個性只顯示最高的 1 項（只從親人、好奇、慵懶、傲嬌四項選），其餘顯示「？？？」；同分時顯示哪一項，沿用既有命名畫面個性文字的排序。
2. **揭露條件：** 在 `3` 個不同本地日期看到相關行為即揭露該項；同一天看到多次算 `1` 天。小怪癖例外，不累積天數：該行為第一次出現即揭露（四種都適用；認定方式見 §8.B.5 第 8 點）。紀錄存於 `PetState.traitDays?`（選填，每項最多 `3` 個日期）。

| 特徵 | 相關行為 |
| :---- | :---- |
| 親人 | 生效的 `PetCat` |
| 好奇 | 自己出門，或答應玩球（答應玩球即算 1 天，不論陪玩是否在冷卻） |
| 慵懶 | 醒著時拒絕玩球 |
| 傲嬌 | 先嫌棄再吃，或被惹生氣 |
| 食慾、愛喝水 | 自己吃、自己喝（分別計） |
| 小怪癖 | 出現該怪癖的行為；第一次出現即寫入既有 `discoveredQuirks` 並發出 `TraitRevealed`，不需累積 3 天 |
| 易胖體質（§8.C.6） | 第一次升到體型 `level 1` 時直接揭露，不需累積 3 天 |

3. **通知玩家：** 揭露時發出 `TraitRevealed`。文案使用白話，不顯示數值與內部代號。
4. 特徵發掘只影響顯示，不改變個性數值、外觀、機率或任何亂數序列。
5. **既有存檔：** 沒有 `traitDays` 的既有存檔載入時，食慾或愛喝水累計已滿 `3` 次者，補記 `3` 個日期（`lastSimulatedAt` 的本地日期與前 `2` 日），視為已揭露。原命名畫面已顯示過的前 `2` 項個性一併補記為已揭露（日期同樣為 `lastSimulatedAt` 的本地日期與前 `2` 日），其他特徵從零累計。新規則一律只看 `traitDays`。
6. **可發掘的特徵：** contracts 的 `TRAIT_IDS` 七項（`affection`、`curiosity`、`laziness`、`tsundere`、`appetite`、`thirst`、`easy_gain`）加小怪癖。v2.1.44 起，四種小怪癖都有對應行為，皆可揭露（§8.B.5）。

---

# 4. 核心功能與互動機制

## 4.1 雙平台差異化呈現與生命週期規範

- **Android 端 (全域懸浮與物理互動)：**
  - 透過 Kotlin 原生 `WindowManager` (`SYSTEM_ALERT_WINDOW`) 建立透明懸浮視窗，支援螢幕漫步、邊界轉向、點擊摸頭、長按拖曳與虛擬重力掉落（拖曳與掉落僅觸發短暫抗議動畫，絕不扣減健康值）。
  - **Android 懸浮窗生命週期規範：**
    - 使用者隱藏桌寵至通知列或完全關閉 Overlay 時，僅停止畫面渲染，Game Core 仍透過時間戳正常運作，App 內主房間仍可正常操作。
    - 若使用者於系統設定撤銷 Overlay 權限，App 自動切換為「App 內模式」並保存進度，不產生閃退；手機重新開機後 MVP 不強制背景自動啟動。
    - 進入省電模式時自動降低動畫影格率（FPS）；懸浮視窗不搶奪系統輸入焦點，使用者正在輸入文字時絕不攔截鍵盤或觸控操作。
  - **家門與自己出門（v2.1.37 新增）：** 同一隻貓同一時間只在家裡或手機桌面其中一處。玩家可隨時放養或叫牠回家；家門沒上鎖時，貓也可能自己出門。完整規則見 §8.B.4。iOS 與網頁沒有手機桌面，不提供家門。
  - **開著 App 時（v2.1.42 新增）：** 放養中 App 進入前景時收起桌面的貓，離開前景後在原位置恢復（§8.B.4 第 9 點）。
  - **桌面格線設定（v2.1.42 新增）：** 玩家選擇的桌面格線存在裝置上，啟動時載入套用；沒有紀錄或值無效時使用預設 `4×6`。此為裝置設定，不放入貓的存檔、不改變 `schema_version`，「重置」不清除。
- **iOS 端 (App 內完整互動 + 桌面 Widget)：**
  - 明確定義 **iOS Widget 僅為寵物狀態展示與有限快捷操作入口 (App Intents)**，受 iOS 系統排程限制（約 15～60 分鐘更新），不保證即時動畫或背景持續執行 `Game Core`；完整狀態計算與互動於開啟 App 時執行。

## 4.2 時間差模擬與照護暫停保護 (省電核心)

- **時間區段拆分模擬 (Time-based Simulation)：** 捨棄耗電的背景常駐服務。系統記錄最後模擬時間戳 (`lastSimulatedAt`)，重新開啟時由 `TimeEngine` 將離線期間精準切分為 `0.25` 小時（15 分鐘）刻度（並於邊界／門檻處精確交點切割），依「日間清醒（`07:00~23:00`）」與「夜間休眠（`23:00~07:00`）」區段循序計算需求與健康變化，確保分段模擬與單次長離線模擬結果完全一致。
- **照護暫停保護模式 (Care Pause)：** 玩家忙碌或出差時可手動開啟 Care Pause（MVP 不限制暫停時長）。開啟期間停止 `hunger`、`hydration`、`mood` 衰退與 `health` 連鎖扣減，不進行離線補算；玩家仍可開啟 App 查看寵物與互動，解除暫停後重新以解除當下之時間戳作為模擬起點。v2.1.42 起體型（§8.C.6）於暫停期間一併凍結。
- **環境情境動畫（不影響核心數值）：** 偵測到手機電量低於 20% 呈現打瞌睡、插線充電時呈現開心進食／充電特效，此類系統事件僅作為環境互動動畫，**不直接增減飽食度、水分或健康值**，避免玩家產生數值困惑。

## 4.3 肢體語言與圖示回饋 (MVP 無文字對話)

- **肢體優先：** 初期完全捨棄文字對話氣泡，依賴 2D 肢體動畫（8 種尾巴情緒指標、母雞蹲、貴妃躺、背對生氣等）與動態圖示（🐟、💧、❤️、💢、🏥）搭配貓叫音效表達情緒。v2.1.42 起首頁的狀態提示（如「牠在手機桌面玩」）不屬於本節無文字對話的限制。

## 4.4 照護與商店探索系統

- **日常照護：** 每日免費提供基礎乾糧與過濾飲用水（0 積分、不設付費門檻，無限使用且不扣背包庫存，支援正常早晚多次登入與緊急救援補給食水）；以「每日一次登入之標準免費照護方案（3 份免費乾糧 + 4 份免費飲水 + 3 次摸頭與玩耍互動）」作為最低照護負擔基準，即足以長期維持貓咪基本健康，不得將免費照護設計成付費門檻，亦不得因未購買品牌商品而受到不可逆懲罰。
- **貓碗與自己吃喝（v2.1.35 新增）：** 玩家把食物與水放進碗裡（按「餵食」／「喝水」即把免費乾糧／飲水補到全滿），貓依自己的食性與需求自行吃喝，玩家離線時也一樣。放入的食物與水會隨時間變得不新鮮，需要更換。免費乾糧與飲水仍無限供應、不扣背包庫存。完整規則見 §8.C.4。
- **原生廣告商店：** 玩家累積積分後可選購一般罐頭／零食或品牌合作商品，點擊商品詳情可查看真實成分與營養分析；購買後的商品進入背包，由玩家自主選擇使用時機。

---

# 5. 技術架構與工程原則 (Monorepo + Platform Decoupling)

## 5.1 嚴格平台解耦與開發階段規範

1. **嚴格平台解耦 (Platform Decoupling)：** Game Core 必須為純 TypeScript 跨平台模組，所有時間、時區、隨機數、存檔、外部設定與平台資訊均透過依賴注入（Dependency Injection）或外部輸入提供，必須能在 Windows Node.js 環境獨立執行與測試。
2. **【Phase A 必須實作】：**
   - 純 TypeScript Game Core（`packages/game-core`）。
   - 跨模組型別契約（`packages/contracts`）。
   - 本機 Config Loader（讀取 `content/` 目錄及其子目錄中的版本化 JSON 設定檔，負責檔案讀取、完整性檢查與 Schema 驗證；Game Core 只接受已通過驗證的設定物件）。
   - `Clock`（含 `now()` 與 `getTimezoneOffsetMinutes()`）／`RandomGenerator` 依賴注入。
   - 防損 JSON 存檔（`.tmp` → 驗證 → `.bak` → 原子替換）。
   - Vitest 單元、整合及長時間模擬驗收測試。
   - 本機操作與可視化驗收介面（`apps/local-cli` 與 `apps/local-sandbox` 本機網頁測試看板，唯讀消費 `PetViewModel` 與發送 `GameCommand`）。
3. **【Phase A 預留介面】：**
   - `GameRepository` 介面。
   - `PetViewModel` 契約。
   - `GameEvent` 結構。
   - 商業化廠商商品匯入相容之 `food-catalog` 三區塊 Schema（見 §8.C.2）。
4. **【Phase A 不實作 / 後續階段】：**
   - 遠端設定檔下載及更新機制（Phase D 導入）。
   - Android WindowManager 原生模組。
   - iOS WidgetKit。
   - SQLite。
   - Google Drive 備份。
   - Firebase 串門子與社交信箱。
   - LLM API。
   - **明確禁止在 Game Core 內使用：** `window` / `document`（Browser 專屬）、`fs` / `path` / `process`（Node.js 專屬）、`Date.now()`（導致時間不可控）、依賴主機系統時區之 `new Date().getHours()` / `getTimezoneOffset()`、`Math.random()`（破壞固定 Seed 重現性）、React / React Native、Kotlin / Swift API 以及直接發起網路請求。
5. **設定檔外部載入與驗證 (Config Loader) 及商業化發佈架構：**
   - **Phase A（Windows 本機驗證）：** 僅實作本機 JSON 載入及 Schema 驗證（`config-loader` 直接讀取專案內 `content/` 目錄及其子目錄 `genetics/`、`traits/`、`behavior-rules/`、`products/` 之版本化靜態 JSON，執行 Schema 驗證後注入 Game Core），不實作遠端設定下載。Game Core 不負責讀取檔案或解析外部資料來源。
   - **Phase B ～ C：** 不要求實作 Remote Config Provider。
   - **Phase D（配合商店與品牌商品目錄導入）：** 實作 Remote Config Provider，必須支援遠端版本檢查（`manifest.json`）、設定檔下載、本機快取、Schema 驗證及載入失敗時的 Fallback 機制；遠端服務平台不預先指定（商業上線建議採靜態物件儲存＋CDN，例如 Cloudflare R2，且支援內部批次 CSV 與未來品牌商第三方 API 經審核管線匯入）：
     1. **玩家手機 App 嚴禁直接呼叫各品牌廠商之第三方 API**；廠商 API 或 CSV 須經拾暖匯入與平衡白名單驗證管線合併為簽核版靜態 JSON 發佈至 CDN。
     2. 遠端設定來源不得與 Game Core 耦合；Game Core 只接受已通過 Schema 驗證的設定物件。
     3. Remote Config Provider 負責處理遠端資料來源、版本檢查、下載及快取。
     4. 更換遠端 Provider 不得要求修改 Game Core 的遊戲規則或計算邏輯。
6. **離線優先 (Offline-first) 與免防作弊設計：** 個人陪伴養成無 PvP 與排行榜，不建置伺服器結算；僅保留存檔版本遷移（Migration）、格式防損驗證與本機每日領取防重機制。
7. **呈現與存檔分離：** 存檔僅保存基因、數值、記憶與時間戳，不儲存動畫影格；統一由 `BehaviorEngine` 輸出單一標準結構 `BehaviorDecision`，再由 `GameEngine` 轉換為跨平台唯讀契約 `PetViewModel` 交由各平台 Renderer 呈現。

## 5.2 技術選型與跨平台呈現契約 (PetViewModel)

| 架構層級 | 技術選型 | 開發階段與責任 |
| :---- | :---- | :---- |
| 遊戲核心 (100% 共用) | 純 TypeScript (`packages/game-core`) | **Phase A 必須實作。** 負責品種傳承、性格、需求與健康平衡、`TimeEngine`、`BehaviorEngine` 與經濟規則，零平台依賴。 |
| 設定載入與契約層 | TypeScript (`config-loader` / `contracts`) | **Phase A** 實作本機 JSON 載入、Schema 驗證與跨模組資料契約。遠端 Provider 配合商店與品牌商品目錄於 **Phase D** 導入（Phase B ～ C 不要求實作）。 |
| 本機驗證介面 | Node CLI (`apps/local-cli`) ＋ 本機 Web 測試看板 (`apps/local-sandbox`) | **Phase A** 隨各規格同步漸進實作，供 PO 直接開瀏覽器或終端機操作抽盲盒、快轉時間、逛商店與檢視長時模擬曲線，並提前驗證 `PetViewModel` 契約。 |
| 跨平台 UI 層 | React Native + TypeScript（Phase B 垂直切片第一版採 React DOM + Vite 預覽並驗證於 Android，見 `ADR-006`） | **Phase B** 依 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) 先行交付「選父母 → 生小貓」垂直切片，再銜接 App 主房間、領養、設定介面，以及商店與商品成分頁之靜態 UI Prototype（僅使用固定 Mock Data 驗證版面與動線，不含實際購買、積分與經濟結算）；正式商店功能（商品目錄、積分、購買、背包、商品探索任務與 Remote Config）統一於 **Phase D** 實作。 |
| Android 原生適配器 | Kotlin (`WindowManager`) | **Phase B** 驗證 Android 透明懸浮窗、生命週期管理、觸控拖曳、重力物理與系統電量事件回傳。 |
| iOS 原生適配器 | Swift / SwiftUI (`WidgetKit`) | **排在最後階段執行（依 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) S2 暫緩而非取消，不阻擋 Phase B 結案）。** 未來 iOS 階段驗證桌面 Widget 狀態展示、App Intents 快捷操作佇列與 App Group 資料共享。 |
| 本機與雲端資料流 | JSON (Phase A) / SQLite (Mobile) | **Phase A** 使用防損 JSON 存檔；Mobile 階段導入 SQLite；後續才評估 Google Drive 個人備份與 Firebase 社交信箱。 |

**跨平台統一呈現契約 (`PetViewModel` Schema)：**  
平台端嚴禁自行計算需求或決定行為，一律唯讀消費 `PetViewModel` 完整欄位契約：

- `petId` (`string`)、`name` (`string`)、`microchipId` (`string | null`)、`appearance` (`PetAppearance`)
- `needs` (`{ hunger, hydration, mood, health }`)
- `behavior` (`{ animationId: AnimationId, tailState: TailState, iconIds: IconId[], soundId: SoundId | null, durationMs: number }`)（註：`interruptible` 與 `cooldownMs` 僅供 Game Core 內部狀態機仲裁，不拋出給 ViewModel）
- `display` (`{ isSleeping: boolean, isHealthCritical: boolean, recoveryState: RecoveryState, isCarePaused: boolean }`)（其中 `isSleeping = (behavior.animationId === "sleep")`；`isHealthCritical = (pet.health < 40)`；`recoveryState = pet.recoveryState`；`isCarePaused = pet.isCarePaused`）
- `bowls`（v2.1.35 新增）：`food`、`water` 各為 `{ itemId: ItemId | null, servings: number, fill: "empty" | "half" | "full", freshness: "fresh" | "stale" | "spoiled" | null, dull?: boolean }`，由 Game Core 依 §8.C.4 算出，空碗時 `itemId` 與 `freshness` 為 `null`。v2.1.42 新增選填 `dull`：新鮮度 `< 50` 為 `true`；`fresh`／`stale`／`spoiled` 不變，`spoiled`（`< 30`）用於灰黑與驚嘆號。平台不得自行計算新鮮度
- `revealedFeedingTraits`（v2.1.35 新增）：`{ appetite, thirst }`，未揭露者為 `null`
- `homeDoorLocked`（v2.1.37 新增）：家門是否上鎖（`boolean`）
- `litterBox`（v2.1.41 新增，選填）：`{ pee, poop, level, overdue }`；`level` 為 `"clean" | "pee" | "poop" | "both"`（依尿尿與便便次數是否大於 `0` 決定），`overdue` 依 §8.C.5 第 6 點，皆由 Game Core 算出
- `updatedAt` (`number`，Unix timestamp ms)

## 5.3 Monorepo 專案目錄結構

本專案正式 Repository 名稱為 `shinuan`，本機專案根目錄及 GitHub Repository 均以 `shinuan/` 為根目錄。以下為專案完整目標目錄結構，各目錄依照 Phase A、Phase B 及 Future Phase 逐步建立，不要求初期一次建立所有目錄或實作所有功能：

- **`shinuan/`（根目錄）**
  - `.gitignore`、`AGENTS.md`、`CLAUDE.md`、`ROADMAP.md`、`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`tsconfig.base.json`、`vitest.config.ts`
  - **`.claude/agents/`：** `architect.md`、`developer.md`、`qa.md`、`reviewer.md`
  - **`.github/`：** `copilot-instructions.md`
  - **`docs/`：** `PRD/`、`specs/`、`architecture/`、`decisions/`、`acceptance/`（另含本機未版控保護區 `PO-step-by-step/`）
  - **`scripts/`：** Repo 完整性、PRD 保護與 Game Core 純淨度自動檢核腳本
  - **`packages/`：**
    - `game-core/`：純 TypeScript 遊戲核心（`domain/`、`engine/`、`ports/`）
    - `contracts/`：跨模組資料契約（Command、Event、ViewModel、Save Schema、Config Schema）
    - `config-loader/`：設定檔載入與 Schema 驗證模組
  - **`apps/`：**
    - `local-cli/`：Phase A Windows 本機 CLI 測試介面
    - `local-sandbox/`：Phase A 本機網頁可視化驗收看板（消費 `PetViewModel`）
    - `mobile/`：React Native 手機端專案（Phase B 建立：`android/`、`ios/`、`src/`）
  - **`content/`：** 版本化靜態設定檔（`genetics/`、`traits/`、`behavior-rules/`、`products/`）
  - **`assets/`：** 貓咪圖層素材、動畫、圖示與音效（依 Phase B 需求逐步建立）
  - **`tests/`：** `unit/`、`integration/`、`simulation/`、`fixtures/`
  - **`test-results/`：** 測試執行結果與模擬輸出摘要（過程暫存另置於外部 Dropbox 任務目錄，不汙染主 Repo）

### 目錄用途及開發階段說明

1. **根目錄工程設定：** `package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`tsconfig.base.json`、`vitest.config.ts`、`.gitignore`（強制包含 `/docs/PO-step-by-step/`）、`AGENTS.md`、`CLAUDE.md`、`ROADMAP.md`。
2. **AI Agent 設定：** `.claude/agents/`（SHIZHAN 公司基準＋拾暖產品附加規則）、`.github/copilot-instructions.md`。
3. **文件管理：** `docs/PRD/`（唯一正式產品需求文件 `.md`，納入 Git 版控）、`docs/specs/`（大／中／小規格拆解地圖）、`docs/architecture/`、`docs/decisions/`（ADR）、`docs/acceptance/`。
4. **核心套件 (`packages/`)：** `game-core/`、`contracts/`、`config-loader/`。
5. **應用程式 (`apps/`)：** Phase A 建立 `local-cli/` 與 `local-sandbox/`；Phase B 建立 `mobile/`。
6. **設定與素材 (`content/` 與 `assets/`)：** `content/` 放置版本化靜態設定檔（Config Loader 載入範圍須涵蓋 `genetics/`、`traits/`、`behavior-rules/`、`products/` 等子目錄，不得僅掃描根目錄）；`assets/` 依 Phase B 需求建立。
7. **測試管理（測試程式與測試結果分離）：** 統一於根目錄 `tests/` 保存可執行 Vitest 測試程式碼（`unit/`、`integration/`、`simulation/`、`fixtures/`）；過程性 QA 報告與交接包依拾戰 MOS v0.3 保存於外部 Dropbox 任務目錄，不塞入主 Repo。
8. **Phase A 初期目錄建立範圍：** 優先建立根目錄工程設定、`packages/`、`apps/local-cli/`、`apps/local-sandbox/`、`content/`、`tests/`、`scripts/`、`docs/` 及 AI 規範。`apps/mobile/` 與 `assets/` 依 Phase B 階段建立，不得提前擴大 Phase A 範圍。

## 5.4 AI 協作與工程管理規範（銜接拾戰 AI Studio 公司治理制度）

### 5.4.1 公司治理銜接原則

本專案屬 **拾戰 AI Studio（SHIZHAN）** 旗下產品，正式導入拾戰已核准生效之公司級治理制度（`P-08 v0.3`、`GOV-003 v0.1`、`MOS v0.3`），同時**完整保留拾暖產品專屬加嚴保護規則**：

- **任務管理與交付流：** 採 GitHub Issues ＋ Branch ＋ PR 工作流（取代早期手動搬移 `tasks/` 檔案之舊制）；本機安裝 `.git/hooks/pre-push` 防止直推 `master`；Merge 維持 PO 親自核准（R3-A）。
- **三模型分工閉環：** Claude Code（核心 Developer ＋ Fallback 深度 QA）→ GitHub Copilot Free 主視窗（獨立 `git worktree` QA）→ Gemini（規格拆解／規劃協調／獨立 Reviewer 子代理），採 Dropbox 共用目錄檔案交接與對話 3 行短回報控管 Token 成本。
- **能力誠實標示：** 所有驗證與隔離狀態嚴格區分 `VERIFIED` / `PARTIALLY VERIFIED` / `UNVERIFIED` / `UNAVAILABLE`。

### 5.4.2 角色與職責

1. **PO (Product Owner)：** 負責產品需求、功能優先順序、範圍決策與 PR 最終合併核准；核准核心數值、規則及重大架構變更；負責最終驗收。
2. **規劃／協調顧問（Gemini 主對話）與 AI Manager（Claude）：** 依任務拆解大／中／小規格、撰寫自足派工包、追蹤 Issue／PR 與交付證據；嚴禁子代理間上下文汙染。
3. **Architect (架構師)：** 負責跨模組邊界、資料契約與重大技術方案分析；重大決策以 Proposed 提交 PO 核准。
4. **Developer (工程師)：** 依核准之小規格與派工包於任務分支實作程式碼、設定與測試，建立 PR（不自行 Merge），並聲明開發自測不等於 QA 獨立驗收。
5. **QA (獨立品質驗證)：** 於獨立 `git worktree` 針對 PR head commit 獨立執行 Vitest 與邊界測試，輸出可追溯報告並判定 `PASS` / `FAIL` / `INCOMPLETE`；不得修改正式 Game Core 程式碼或調整 PRD 預期值。
6. **Reviewer (獨立審查者)：** 以乾淨獨立上下文審查 PR diff、PRD 符合性、禁區保護與 QA 證據，判定 `APPROVED` / `CHANGES REQUESTED`。

### 5.4.3 拾暖產品專屬變更保護紅線（不可放寬）

1. **Protected PO Notes 絕對禁區：** `docs/PO-step-by-step/` 為 PO 個人筆記保護區，未經 PO 逐次明確授權嚴禁任何讀取、列舉、搜尋、雜湊或 Git 操作；`.gitignore` 必須永久保留 `/docs/PO-step-by-step/`。
2. **PRD 數值保護：** AI Agent 不得自行修改已核准的核心遊戲數值、公式、基因機率、健康保護規則與驗收預期值；規格不明確或衝突時立即停止並提交 PO 判定。
3. **Game Core 平台純淨度保護：** `packages/game-core` 嚴禁引入平台 API、檔案系統、系統時鐘／時區與非注入亂數。
4. **依賴套件保護：** 安裝、移除或更新依賴套件前須經任務授權。
5. **測試獨立性：** Developer 自測不能取代獨立 QA 驗收；QA `PASS` 且 Reviewer `APPROVED` 後方得提交 PO 合併。

---

# 6. 長期留存與防流失機制 (User Retention)

1. **破壞第四面牆的情境彩蛋：** 偵測深夜使用手機時，寵物做出催促睡覺的肢體反應（打哈欠、指著時鐘圖示），且不阻止玩家主動互動。
2. **動態偏好與挑食機制：** 寵物偶爾對單一食物失去新鮮感，引導玩家探索商店內其他商品與成分。
3. **照護暫停保護機制 (Care Pause)：** 針對忙碌或出差玩家提供無懲罰的暫停衰退保護，維持零壓力陪伴定位。
4. **微型月卡與送養重置機制（商業驗證後導入）：** 月卡定位為純裝飾與便利（如專屬房間背景、特殊動畫、照護歷史紀錄），絕不將「避免寵物受苦」作為付費門檻；送養重置須經二次確認，重置目前寵物養成狀態但保留全域設定與已解鎖圖鑑。

---

# 7. 開發與實作路線圖 (Windows 核心驗證 ➔ 雙平台 MVP)

- **Phase A：Windows Local Core Prototype（第一優先，0 手機環境依賴）**
  - 建立 Monorepo、`packages/game-core`、`contracts`、`config-loader`（Local 模式）、`apps/local-cli` 與 `apps/local-sandbox` 本機網頁可視化驗收看板。
  - 實作基因生成、三層行為決策、0.25 小時步進之精確交點時間模擬、健康救援狀態機、經濟與防損 JSON 存檔（`.tmp` 寫入驗證與 `.bak` 備份），並通過 Vitest 單元、整合與 365 天長時模擬測試。
- **Phase B：Renderer Proof of Concept（渲染、垂直切片與 Android 懸浮窗骨架驗證）**
  - 建立單隻「測試貓」與最少必要動畫（`idle`、`walk`、`sit`、`sleep`、`eat`、`pet`）（對應 §8.B.3 之 P0-B；`cat_loaf` 與 `play` 延至 Phase C），並依已拍板之 [ADR-001](../decisions/ADR-001-animation-engine-rive.md) 正式採用 **Rive（Rive State Machine + Runtime）** 作為唯一預設 2D 互動動畫與換裝渲染引擎，驗證 7 大圖層換裝與動態著色相容性。
  - 依已生效之 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)（S1／S2）：**不另設 Windows 產品線**（Windows 瀏覽器預覽僅為驗證可帶至 Android 之成果）；先完成「選父母 → 生小貓」垂直切片與 Android 實機驗證，再推進 Android Kotlin 懸浮窗與 App 畫面消費同一份 `PetViewModel` 的一致性；**iOS SwiftUI Widget 排在最後執行（暫緩而非取消），不阻擋 Phase B 結案**。（領養頁、商店與商品成分頁於本階段僅以固定 Mock Data 製作靜態 UI Prototype，不含真實領養寫入、購買、積分發放與經濟結算；正式領養留待 Phase C，正式商店與探索積分留待 Phase D）。
- **Phase C：Pet MVP（雙平台單貓陪伴上線）**
  - 開放領養（MVP 限制單一帳號飼養一隻貓，確保模擬與懸浮窗體驗穩定）、7 層外觀生成、基礎性格與互動、完整需求與健康循環、SQLite 存檔與版本遷移（Migration）。
- **Phase D：商店與內容型原生廣告驗證**
  - 上線積分系統、商品背包、商店與「成分與營養分析」詳情頁，導入 Remote Config（CDN 靜態發佈）與商品批次／品牌商第三方 API 匯入審核管線，放入 5～10 款模擬與合作品牌商品，驗證玩家探索意願與留存數據。
- **Phase E：長期陪伴、社交與終極 LLM 願景**
  - 依序擴充 Google Drive 個人雲端備份、Firebase 好友串門子、計步與戶外散步、回憶相簿；待留存與商業模式成熟後，於最後階段接入 LLM API（僅讀取性格與記憶進行語言表達，搭配 BYOK 或對話券控管成本）。

---

# 8. 系統細部規格展開 (PM & RD 開發基準)

## 8.A 貓咪基因與圖鑑設定表 (Trait Inheritance Spec)

### 8.A.1 完整寵物與基因資料模型 (PetState & PetGenetics Schema)

1. **`PetGenetics`（生成後永久鎖定，隨版本升級不得重算）：**
   - `seed` (`string`)：生成該貓咪時使用的隨機種子（轉換為 `mulberry32-v1` 32-bit 無號整數時，全專案統一使用 **FNV-1a 32-bit** 雜湊演算法）。
   - `prngAlgorithmVersion` (`string`)：偽隨機數演算法識別碼（如 `"mulberry32-v1"`）。
   - `geneticsVersion` (`string`)：遺傳邏輯版本號（如 `"1.0.0"`）。
   - `rulesVersion` (`string`)：品種與相容性設定檔版本號（如 `"v1"`）。
   - `fatherBreed` / `motherBreed` (`BreedId`)：父母品種識別碼。
   - `fatherPetId` / `motherPetId` (`string | null`)：父母貓咪之系統識別編號（對應父母的 `PetState.id` 或 `PresetParentCat.parentId`，生成後永久鎖定供未來族譜追溯；純品種池模式領養誕生時預設為 `null`）。
   - `gender` (`"male" | "female"`，v2.1.30 選填增量，個體父母模式必填)：貓咪性別。
   - `coatGenotype` (`CoatGenotype`，v2.1.30 選填增量，個體父母模式必填)：真實毛色、毛長（`L/l`）與底層虹膜色素（`irisPigment`）基因型。
   - `coatLength` (`"short" | "long"`，v2.1.30 選填增量，個體父母模式必填)：由 `L/l` 推導之毛長表現型。
   - `noseColor` / `pawPadColor` (`{ id: string; hex: string; secondaryHex?: string | null }`，v2.1.30 選填增量，個體父母模式必填)：由 `coatGenotype` 確定性推導之鼻頭與肉球顏色。
   - `easterEggs` (`readonly GeneticsEasterEggId[]`，v2.1.30 選填增量)：誕生時觸發之遺傳彩蛋識別陣列（如 `rare_male_calico`、`rare_male_tortoiseshell`）。
   - `appearance` (`PetAppearance`)：最終確定的 7 大圖層 ID 與 `colorParams`（唯一渲染依據），其中 `colorParams` 結構固定為：
     ```ts
     interface ColorParams {
       primaryHex: string;         // 調整後主毛色 HEX（如 "#E89246"）
       secondaryHex: string | null; // 調整後重點色／輔色 HEX（無輔色時為 null）
       lightnessDelta: number;     // HSL 明度微調係數，範圍 [-0.08, +0.08]
       saturationDelta: number;    // HSL 飽和度微調係數，範圍 [-0.08, +0.08]
     }
     ```
2. **`PetState`（主存檔核心實體）：**
   - `id` (`string`)：每隻貓咪出生時即核發之系統唯一識別編號 (UUID，永久不變)。
   - `name` (`string`)：貓咪名稱（1～12 字元）。
   - `microchipId` (`string | null`)：寵物晶片號碼（對應現實寵物晶片，採 ISO 11784 15 碼格式預留；領養誕生時預設為 `null`，保留日後「帶去獸醫院打晶片」或「飼主手動登錄自家真貓晶片號」之儀式感；寫入後永久鎖定，不隨改名或版本升級遺失）。
   - `ageInDays` (`number`)：遊戲累計天數（預設 `0`）。
   - `growthStage` (`"kitten" | "young" | "adult" | "senior"`)：外觀成長階段（MVP 固定為 `"adult"`）。
   - `genetics` (`PetGenetics`)：不可變遺傳與外觀資料。
   - `basePersonality` (`object`)：基礎人格數值（`0~100`）：`affection`（親人）、`laziness`（慵懶）、`tsundere`（傲嬌）、`curiosity`（好奇）。
   - `quirks` (`QuirkId[]`)：小怪癖 ID 陣列（最多 2 個）。
   - `discoveredQuirks` (`QuirkId[]`，v2.1.30 選填增量，預設 `[]`)：玩家已於陪伴互動中發現並解鎖顯示的小怪癖子集（領養預覽與剛領養時為空，不提前暴雷）。
   - `memories` (`object`)：行為統計記憶（`totalPets`、`totalPlays`、`foodCategoryCounts`、`dailyBuckets: Record<string, { pets: number; plays: number; wetFoods: number; premiumFoods: number; totalInteractions: number }>`，保留最近 30 個本地日期 `YYYY-MM-DD` 鍵值，超過 30 日自動滾動清理）。計算時機：每次執行有效互動指令（`FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet`，v2.1.35 起含生效的 `FillBowl`）後立即重算 `basePersonality`；每次開啟 App 跨日結算時亦重算一次。
   - `needs` (`object`)：即時需求數值（嚴格限制 `0~100`）：`hunger`（飽食）、`hydration`（水分）、`mood`（心情）。
   - `health` (`number`)：健康值（嚴格限制 `10~100`，設 `10` 為保護下限）。
   - `recoveryState` (`"NORMAL" | "CRITICAL" | "RECOVERY_BOOST" | "NATURAL_RECOVERY"`)：健康狀態機階段。
   - `recoveryBoostAccumulatedHours` (`number`)：當前救援週期已累積之有效加速恢復時數（上限 `2.0` 小時）。
   - `lowMoodDuration` (`{ below40Hours: number; below20Hours: number }`)：連續低心情持續時間（小時），隨存檔持久化以防重啟重置。
   - `isCarePaused` (`boolean`)：照護暫停保護開關（預設 `false`）。
   - `coins` (`number`)：持有積分（開局預設 `200`，不得為負數）。
   - `inventory` (`Record<ItemId, number>`)：背包物品數量表（免費品不列入庫存扣減）。
   - `lastSimulatedAt` (`number`)：最後模擬結算 Unix 時間戳 (ms)（時間單一權威來源）。
   - `foodBowl`、`waterBowl` (`{ itemId: ItemId; servings: number; placedAt: number } | null`，v2.1.35 選填增量，預設 `null`)：食物碗與水碗的商品、剩餘份數（正整數）與放入時間戳 (ms)；最後 1 份吃完即設為 `null`。
   - `selfFeedingStats` (`{ meals: number; drinks: number; lastMealAt?: number; lastDrinkAt?: number }`，v2.1.35 選填增量，預設 `{ meals: 0, drinks: 0 }`)：貓自己吃、喝的累計次數（計次方式見 §3.2），用於揭露天生食性。`lastMealAt`、`lastDrinkAt`（v2.1.36 選填增量）為最後一次計入吃、喝的 Unix 時間戳（ms），用於避免同一時間點重複計次（時間相差在 §8.C.1 的時間誤差容許值內，視為同一時間點）；從未計次時不存在。既有存檔已有次數但缺少對應時間戳者，保留原次數並視為該時間點尚未計次，下一次吃喝照常計次並寫入時間戳；自此起適用去重。
   - `homeDoor` (`{ locked: boolean; lastCheckedSlot: number | null }`，v2.1.37 選填增量，預設 `{ locked: true, lastCheckedSlot: null }`)：家門是否上鎖，以及最後一個已用掉的出門判定時段（§8.B.4）。貓目前在家或在桌面不寫入存檔，以懸浮窗服務是否執行為準。
   - `litterBox` (`{ pee: number; poop: number; dirtySince: number | null; bladder: number; bowel: number; pending: { kind: "pee" | "poop"; dueAt: number }[] }`，v2.1.41 選填增量，預設 `{ pee: 0, poop: 0, dirtySince: null, bladder: 0, bowel: 0, pending: [] }`)：貓砂盆內容與尚未排出的累計量（§8.C.5）。
   - `body` (`{ fatKcal: number; level: 0 | 1 | 2; playDate: string | null; playCount: number }`，v2.1.42 選填增量，缺失視為 `{ fatKcal: 0, level: 0, playDate: null, playCount: 0 }`)：體脂熱量與體型等級，以及當日已計熱量消耗的陪玩次數（§8.C.6）。
   - `traitDays`（v2.1.42 選填增量，缺失視為空）：特徵發掘紀錄，每項最多 `3` 個本地日期 `YYYY-MM-DD`（§3.3）。

### 8.A.2 初期收錄 6 大基礎品種初始特徵池 (`breeds.v1.json`) 與變異分布

1. **權重池配置與稀有突變分布 (`traits.v1.json`)：**
   - 各品種在七大圖層上的預設候選池規則如下：`coatPattern`（花色圖層）具 70% 主花色 / 30% 次花色雙候選池（米克斯 `tabby_mackerel` 70% / `calico` 30%、曼赤肯 `bicolor_tuxedo` 70% / `calico` 30%、布偶 `colorpoint` 70% / `bicolor_tuxedo` 30%、英短 `solid` 70% / `tabby_mackerel` 30%、異國 `tabby_mackerel` 70% / `colorpoint` 30%、緬因 `tabby_mackerel` 70% / `tortoiseshell` 30%）；其餘 6 大圖層（`head`、`ears`、`eyes`、`pupilColor`、`tail`、`body`）各品種預設為 100% 品種代表特徵（如下表完整定義）。
   - 第二階段變異路徑：設有稀有突變之 4 個圖層（`ears: "folded_tip"`、`pupilColor: "heterochromia_blue_gold"`、`coatPattern: "starry_rare"`、`tail: "kinked_kirin"`），在進入變異路徑時，**75%** 從該圖層合法通用特徵白名單等權重隨機抽取、**25%** 觸發該圖層之稀有突變；未設有稀有突變之 3 個圖層（`head`、`eyes`、`body`），變異路徑 **100%** 從該圖層合法通用特徵白名單等權重隨機抽取。

| 品種 ID (`BreedId`) | 顯示名稱 | 初始預設特徵池 (Trait Pool - 七層完整定義) | 基礎性格傾向 (0~100) | 合法毛色 HEX 色碼區間 (Shader 基準) |
| :---- | :---- | :---- | :---- | :---- |
| `domestic` | 米克斯 | `head: standard_round`, `ears: pointed_medium`, `eyes: almond`, `pupilColor: amber`, `coatPattern: tabby_mackerel`, `tail: long_straight`, `body: normal` | 親人 60 / 慵懶 50 / 傲嬌 50 / 好奇 80 | 橘 `#E68A3E~#F5C284`、虎斑 `#6E5D4F~#A89888`、黑 `#2B2B2B`、白 `#F8F8F8` |
| `munchkin` | 曼赤肯 | `head: standard_round`, `ears: small_round`, `eyes: big_round`, `pupilColor: copper`, `coatPattern: bicolor_tuxedo`, `tail: long_straight`, `body: short_legs` | 親人 75 / 慵懶 45 / 傲嬌 40 / 好奇 85 | 乳白 `#F5E6D3`、三花混色 `#D98245` + `#333333`、藍灰 `#7A8591` |
| `ragdoll` | 布偶貓 | `head: standard_round`, `ears: pointed_medium`, `eyes: big_round`, `pupilColor: sapphire`, `coatPattern: colorpoint`, `tail: fluffy_plume`, `body: large_fluffy` | 親人 90 / 慵懶 75 / 傲嬌 20 / 好奇 50 | 奶油白底 `#FAF5EE` 搭配海豹重點色 `#4A3728` 或藍重點色 `#6B7A8F` |
| `british_shorthair` | 英國短毛貓 | `head: chubby_round`, `ears: small_round`, `eyes: big_round`, `pupilColor: copper`, `coatPattern: solid`, `tail: short_bobtail`, `body: chubby` | 親人 55 / 慵懶 85 / 傲嬌 65 / 好奇 40 | 經典藍灰 `#6C7680~#8C96A0`、銀漸層 `#D8DEE3`、金漸層 `#D9A760` |
| `exotic` | 異國短/長毛 (加菲/喜馬拉雅) | `head: flat_face`, `ears: small_round`, `eyes: big_round`, `pupilColor: copper`, `coatPattern: tabby_mackerel`, `tail: short_bobtail`, `body: chubby` | 親人 70 / 慵懶 80 / 傲嬌 55 / 好奇 45 | 橘紅 `#D97236`、奶油重點色 `#F2E4D5` + 巧克力重點 `#5C4033` |
| `maine_coon` | 緬因貓 | `head: square_muzzle`, `ears: tufted_large`, `eyes: almond`, `pupilColor: emerald`, `coatPattern: tabby_mackerel`, `tail: fluffy_plume`, `body: giant_fluffy` | 親人 80 / 慵懶 50 / 傲嬌 35 / 好奇 75 | 棕虎斑 `#594636~#8C735B`、煙燻黑 `#3A3D40`、紅虎斑 `#C86D3B` |

### 8.A.3 七大外觀圖層枚舉與確定性相容修正規則 (`appearance-compatibility.v1.json`)

1. **七大圖層枚舉：**
   - `head`：`standard_round`、`chubby_round`、`flat_face`、`square_muzzle`
   - `ears`：`pointed_medium`、`small_round`、`tufted_large`、`folded_tip`（稀有突變）
   - `eyes`：`almond`、`big_round`、`droopy_cute`
   - `pupilColor`：`amber`、`emerald`、`sapphire`、`copper`、`heterochromia_blue_gold`（稀有突變）
   - `coatPattern`：`solid`、`tabby_mackerel`、`bicolor_tuxedo`、`colorpoint`、`calico`、`tortoiseshell`、`starry_rare`（稀有突變）
   - `tail`：`long_straight`、`fluffy_plume`、`short_bobtail`、`kinked_kirin`（稀有突變）
   - `body`：`normal`、`chubby`、`short_legs`、`large_fluffy`、`giant_fluffy`
2. **確定性相容修正規則 (`appearance-compatibility.v1.json`)：**
   - **執行順序與單次循序套用規範：** 固定依序執行 **規則 1 ➔ 規則 2 ➔ 規則 3**（單次循序執行，不反覆迴圈重跑）。前一條規則修正後的外觀狀態直接作為下一條規則的判斷輸入（例如同時出現 `head === "flat_face"`、`body === "giant_fluffy"`、`ears === "folded_tip"` 時，先由規則 1 將 `body` 修正為 `"chubby"`，後續檢查規則 3 時因 `body` 已非 `"giant_fluffy"` 而不再觸發）；若多條規則依序檢查時均符合條件，則全部依序執行。規則 1 ➔ 2 ➔ 3 執行完畢後進行最終合法性檢查（確認七大圖層皆為合法枚舉且不再違反規則 1～3），若仍不合法才觸發規則 4 回退 `SAFE_DEFAULT_APPEARANCE`。
   - **規則 1（跨圖層：扁臉與大型骨架比例衝突）：** 若 `head === "flat_face"` 且 `body === "giant_fluffy"`，為避免扁臉搭配巨型緬因骨架比例失真，強制將 `body` 修正為 `"chubby"`。
   - **規則 2（跨圖層：重點色與花色遮罩衝突）：** 若 `coatPattern === "colorpoint"` 且 `pupilColor === "amber"`，強制將 `pupilColor` 修正為 `"sapphire"`。
   - **規則 3（跨圖層：稀有折耳與緬因大耳羽衝突）：** 若 `ears === "folded_tip"` 且 `body === "giant_fluffy"`，強制將 `ears` 修正為 `"tufted_large"`。
   - **規則 4（終極安全回退 `SAFE_DEFAULT_APPEARANCE`）：** 若經過單次規則替換後最終驗證仍不合法，直接退回完整七層安全預設組合 `SAFE_DEFAULT_APPEARANCE`：`{ head: "standard_round", ears: "pointed_medium", eyes: "almond", pupilColor: "amber", coatPattern: "solid", tail: "long_straight", body: "normal" }`。
   - *註：未來若開放其他遺傳組合產生 `flat_face + giant_fluffy`，維持 `body` 修正為 `"chubby"` 以確保比例協調。*

### 8.A.4 遺傳生成執行優先級 (Genetics Priority)

為避免特殊骨架規則與一般圖層抽選衝突，強制規定執行順序（全程依固定順序消費同一個 `RandomGenerator` 實例）：

1. **步驟 1（特殊顯性骨架規則優先，僅作用於指定圖層；`body` 與 `head` 均為單一合法枚舉值）：**
   - **曼赤肯 (`munchkin`) `body` 規則：**
     - 若父母雙方皆為 `munchkin`（雙親同種純種品種貓）：子代 `body` 為 **90%** `short_legs` / **10%** `normal`。
     - 若僅一方為 `munchkin`（跨品種配對）：子代 `body` 為 **50%** `short_legs` / **25%** 另一方品種之 `body`（若另一方為 `maine_coon` 則為 `giant_fluffy`，三項互斥合計 100%） / **25%** `normal`。
   - **異國短／長毛 (`exotic`) `head` 規則：**
     - 若父母雙方皆為 `exotic`（雙親同種純種品種貓）：子代 `head` 為 **90%** `flat_face` / **10%** `standard_round`。
     - 若僅一方為 `exotic`（跨品種配對，含與 `domestic` 或其他品種配對）：子代 `head` 為 **60%** `flat_face` / **40%** 另一方品種之 `head`。
2. **步驟 2（一般圖層獨立抽選）：** 其餘未鎖定圖層依固定順序（`head` ➔ `ears` ➔ `eyes` ➔ `pupilColor` ➔ `coatPattern` ➔ `tail` ➔ `body`）逐一獨立抽選：
   - **雙親同種純種品種貓**（`fatherBreed === motherBreed && fatherBreed !== "domestic"`）：**90%** 繼承該品種預設特徵、**10%** 變異路徑。
   - **米克斯 ＋ 純種品種貓**（一方為 `domestic`，另一方為非 `domestic`，不論父／母順序）：**30%** 米克斯預設特徵、**50%** 品種貓預設特徵、**20%** 變異路徑。
   - **其他配對**（不同純種品種貓跨配，或雙親皆為 `domestic`）：**40%** 父系預設特徵、**40%** 母系預設特徵、**20%** 變異路徑。
   - 進入變異路徑時：設有稀有突變之 `ears`、`pupilColor`、`coatPattern`、`tail` 四層為 75% 該圖層通用白名單等權重重組、25% 觸發該圖層稀有突變；無稀有突變之 `head`、`eyes`、`body` 三層為 100% 該圖層通用白名單等權重重組。
3. **步驟 3（確定性相容性修正）：** 依 §8.A.3 固定順序（規則 1 ➔ 規則 2 ➔ 規則 3）執行單次循序衝突替換與最終合法性驗證（未通過則依規則 4 回退 `SAFE_DEFAULT_APPEARANCE`）。
4. **步驟 4（動態毛色微調 `colorParams`）：**
   - 先決定採用的品種色盤：同品種採該品種色盤（100%）；米克斯 ＋ 純種品種貓為 **30%** 米克斯色盤 / **70%** 品種貓色盤；其他跨品種為 **50%** 父方色盤 / **50%** 母方色盤。
   - 從選定品種之合法毛色色盤清單等權重抽出一組色碼（若為區間色則於區間內線性插值取基準色），再於 HSL 空間對明度與飽和度各自進行確定性 `±8%` 微調，寫入 `colorParams`。
5. **步驟 5（小怪癖獨立抽選）：** 於步驟 1～4 全部完成後，才以同一 `RandomGenerator` 依 §3.2 規則抽出 `quirks`（50% 0 個 / 35% 1 個 / 15% 2 個），確保不改變既有外觀結果。

### 8.A.5 個體父母貓、真實遺傳學模型（毛色／毛長／眼色／鼻頭與肉球）與一胎 3～5 隻領養規範 (`preset-parents.v1.json`，v2.1.30 新增)

本節定義正式領養體驗之「具體父母選配＋一胎 3～5 隻」增量規則，與 §8.A.4 純品種模式雙軌並存，**不修改既定純品種 API 與 `TC-01`/`TC-02` 驗收基準**：

1. **資料驅動父母池（`content/genetics/preset-parents.v1.json`）：**
   - 父母候選貓之名字、隻數、外觀圖層與 `CoatGenotype` 一律由外部設定檔驅動，**不寫死於本 PRD 或程式碼**，隨時可自由增刪調整並由 `config-loader` 執行通用不變量驗證：
     - `parentId` 全表唯一且非空；`breedId` 為合法 6 品種之一；6 品種各自至少包含 1 隻公貓（`male`）與 1 隻母貓（`female`）。
     - 內定公貓（`gender === "male"`）禁止配置 `coatPattern === "calico"` 或 `"tortoiseshell"`（對齊真實貓咪 X 染色體遺傳）。
     - 每隻父母之 7 層外觀不含 4 項稀有突變，且不得違反 §8.A.3 相容規則 1～3。
   - **呈現與來源契約：** 系統父母預設 `portraitAssetId: null`，由平台端複用 7 層 2D 貓咪渲染器＋`colorParams` 即時換色繪製（預設父母顯示色取自 `resolveCoatPhenotype(coatGenotype)` 之主／副色，且 `lightnessDelta = saturationDelta = 0`〔不套用 ±8% 微調，`CATROOM-01` D1-Q1〕；目標採「爸爸／媽媽候選貓房」先選品種進房挑選並支援多間房左右切換，第一版垂直切片先採卡片版，取代原皮克敏式選色球，維持零額外寫真立繪美術成本；第一版垂直切片已解除僅開放一對加菲限制，全數 42 隻預設父母〔18 公 × 24 母＝432 組配對〕改由執行期 Game Core `CORE-SIM` 產生一胎；詳見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) U-2／U-6 與 [ADR-007](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md)）；每筆資料預留 `sourceType: "system" | "influencer_ip" | "rescue_shelter"` 與選填 `sourceMeta`（Phase A 全為 `"system"`，暫緩商業繁殖貓舍合作，保留未來網紅貓 IP 與動保中途待領養真貓免費公益合作介面）。
2. **一胎 3～5 隻數量分布與獨立 Seed 派生：**
   - 輸入已驗證之爸爸（`male`）、媽媽（`female`）與 `litterSeed`：以 `litterRng` 抽 1 次決定每胎隻數 — **3 隻 `30%`（`< 0.30`）、4 隻 `40%`（`< 0.70`）、5 隻 `30%`（`>= 0.70`）**。
   - 同胎第 `i` 隻小貓固定派生獨立種子 `kittenSeed = "${litterSeed}#kitten-${i}"`，各自獨立初始化 `mulberry32-v1` PRNG 執行遺傳生成，並永久寫入 `fatherPetId = fatherParent.parentId`、`motherPetId = motherParent.parentId`。
3. **真實貓咪遺傳模型（9 個孟德爾基因座〔8 毛色＋1 毛長〕、眼色、鼻頭／肉球、骨架校正與 E1 彩蛋）：**
   - **子代性別：** 每隻小貓獨立 `50%` 公（`male`）／`50%` 母（`female`）。
   - **X 染色體橘色基因（`O / o`）與 E1 彩蛋：**
     - 母貓（`XX`）固定以 `50/50` 隨機傳遞 1 條 X（`momO`）。
     - **母寶（`female`）：** 自爸爸取其唯一 X 與 `momO` 組成 `[dad.O, momO]`（一 `O` 一 `o` 即表現三花／玳瑁）。
     - **公寶（`male`）：** 當雙親具備雙色基因來源（母為 `O/o`，或爸媽 X 色系互補）時，以 **`2%`** 機率觸發罕見 **XXY 彩蛋**（`orange = ['O', 'o']`，依白斑表現為 `rare_male_calico` 或 `rare_male_tortoiseshell`，UI 須明確向玩家彈出幸運彩蛋祝賀）；其餘 **`98%`** 為正常 XY 公寶（`orange = [momO]`，因此三花／玳瑁母貓生出之公寶自然拆色為 **50% 橘系／50% 非橘系**）。
   - **常染色體毛色與毛長基因座（標準孟德爾 50/50 遺傳）：**
     - 毛色基因座：`B/b`（黑／巧克力）、`D/d`（濃色／稀釋）、`A/a`（虎斑／純色）、`C/cs`（全色／重點色）、`S/s`（白斑）、`W/w`（顯性純白）、`I/i`（銀金漸層抑制），依生物學上位效應（`W` 顯性純白遮罩 > `cs/cs` 重點色〔`S/-` 確定性對應 `bicolor_tuxedo` 雙色重點、`s/s` 對應 `colorpoint` 經典重點〕 > `O/o` 三花／玳瑁 > `O` 橘色上位虎斑 > `o` 黑巧藍丁香搭配 `I/i` 漸層）確定性映射為最終 `coatPattern` 與標準基準 HEX，再套用 §8.A.4 步驟 4 之 HSL `±8%` 微調（含無彩色保護）。
     - **毛長基因座（`coatLength: AllelePair<'L' | 'l'>`，`FGF5`）：** `L`（短毛）顯性 > `l`（長毛）隱性；`l/l` 表現為 `'long'`（長毛）、`L/-` 表現為 `'short'`（短毛）。當子代尾巴不屬於短尾（`short_bobtail`）或麒麟尾（`kinked_kirin`）時，**一般長尾自動連動毛長表現型**：長毛（`'long'`）表現為蓬鬆羽毛尾 `fluffy_plume`，短毛（`'short'`）表現為直尾 `long_straight`。
   - **確定性鼻頭顏色（`noseColor`）與肉球顏色（`pawPadColor`）：** 100% 由 `CoatGenotype` 確定性推導（0 次額外亂數）——純白（`W/-`）與橘／奶油系為粉紅鼻與粉紅肉球；黑／棕系為純黑或磚紅黑框鼻與黑豆豆肉球；藍灰系為藍灰鼻與灰紫肉球；巧克力／丁香系為巧棕／淡紫粉鼻與對應肉球；三花／玳瑁／帶白斑（`S/-`）呈現粉／花鼻與粉黑（或粉灰）相間花肉球；重點色（`cs/cs`）依重點色與雙色白斑對應。
   - **真實貓咪眼色遺傳規則（`pupilColor`，主控基因優先序 ＋ 完全對稱多基因虹膜光譜）：**
     1. **顯性純白 `W/-`：** **`35%` 雙眼藍眼（`sapphire`）、`15%` 藍金異色瞳（`heterochromia_blue_gold`）、`50%` 底層多基因虹膜色**。
     2. **重點色 `cs/cs`（無 `W` 遮罩）：** **100% 表現藍眼（`sapphire`）**。
     3. **帶白斑 `S/-`（非 `W/-` 且非 `cs/cs`）：** **`5%` 藍眼（`sapphire`）、`5%` 藍金異色瞳（`heterochromia_blue_gold`）、`90%` 底層多基因虹膜色**。
     4. **一般無白貓（`w/w`、`C/-`、`s/s`）：** **100% 走底層多基因虹膜光譜**（不無端出現藍眼或異色瞳）。
     5. **完全對稱之底層多基因虹膜光譜（`irisPigment: 0 | 1 | 2` 對應 `emerald=0` 淺綠、`amber=1` 琥珀黃、`copper=2` 深古銅）：** 令 `sum = dadIris + momIris`（`0..4`）：
        - 若 `sum` 為偶數（`0, 2, 4`，整數中點 `mid = sum / 2`）：`25%`（`< 0.25`）往淺 `clamp(mid - 1, 0, 2)`、`50%`（`< 0.75`）維持 `mid`、`25%`（`>= 0.75`）往深 `clamp(mid + 1, 0, 2)`（例：綠×古銅或琥珀×琥珀精確為 `25%` 綠／`50%` 琥珀／`25%` 古銅；綠×綠與古銅×古銅完全鏡像對稱）。
        - 若 `sum` 為奇數（`1, 3`）：`50%`（`< 0.50`）取 `Math.floor(sum / 2)`、`50%`（`>= 0.50`）取 `Math.ceil(sum / 2)`。
   - **骨架真實遺傳校正與驚喜保留（僅作用於個體父母模式，不改動 `S1-03` 純品種模式）：**
     - **雙親皆曼赤肯（`Mk/mk × Mk/mk`）：** 採真實孟德爾存活 `2:1` 比例 — **`2/3`（約 `66.7%`）`short_legs` / `1/3`（約 `33.3%`）`normal`**（單親曼赤肯維持真實 `50% short_legs / 25% 另一方體型 / 25% normal`）。
     - **禁止無中生有顯性短腿與極端扁臉：** 步驟 2 之 `body` 通用變異白名單排除 `short_legs`（僅含 `normal`、`chubby`、`large_fluffy`、`giant_fluffy`）；`head` 通用變異白名單排除 `flat_face`（僅含 `standard_round`、`chubby_round`、`square_muzzle`）；非曼赤肯／非加菲雙親不會憑空變異出短腿或扁臉。
     - **折耳／麒麟尾／星空維持遊戲稀有驚喜：** `ears`（`folded_tip`）、`tail`（`kinked_kirin`）與 `coatPattern`（`starry_rare`，覆寫花紋但保留真實遺傳底色）維持現行 `2.5%～5%` 稀有突變驚喜率；步驟 3 相容規則 1～4、步驟 5 小怪癖與 §3.2 初始 `breedBase` 公式全部沿用。
4. **領養預覽怪癖遮罩契約：**
   - 領養預覽物件（`AdoptionKittenPreview`）僅提供 `hasHiddenQuirks: boolean`（`quirks.length > 0`），嚴禁向預覽 UI 曝露 `quirks` 陣列內容與數量。
5. **R1 每日免費繁育上限與帳號總免費擁有上限：**
   - **R1 防短時間盲抽：** 每個本地日曆日最多免費繁育 **`3` 胎**（記錄於 `DailyLimits.littersGeneratedToday` 與 `lastLitterGeneratedAt`，受既有本地日期與防時鐘回撥保護；垂直切片並依 [ADR-007](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) 實作跨重啟本機持久化〔保存當日胎數與未領養胎 `activePendingLitter`，App 重啟不重算；Android 採 `AsyncStorage`、Web 採 `localStorage`〕與 Android 單調時鐘防調快保護〔同一次開機 `drift > 3,600,000` ms 即 1 小時回傳 `CLOCK_FORWARD_JUMP`；開發測試模式與已知限制 L-1～L-4 詳見 `ADR-007`〕）。當玩家放棄本胎換下一胎前，須明確提示 **「此胎貓咪將由其他玩家領養」** 以喚醒珍視感；用完第 3 胎時鎖定換下一胎，但保留當日最後一胎（3～5 隻）供玩家直接領養，不卡死新手。
   - **帳號總免費擁有上限（`AdoptionSlotPolicy`）：** 改以玩家帳號**總擁有貓咪數**控管（`totalAllowedPets = maxFreeOwnedPets + purchasedExtraPetSlots`；MVP 預設 `maxFreeOwnedPets = 1`、`purchasedExtraPetSlots = 0`，架構支援設為 `n` 並於未來階段提供付費解鎖額外領養名額）；確認領養時不提示其餘兄弟姊妹的去向（v2.1.40）。

---

## 8.B 動畫與行為決策仲裁規格 (BehaviorEngine & FSM Spec)

### 8.B.1 行為決策引擎優先級、同級仲裁與中斷規則

`BehaviorEngine` 輸出單一標準結構 `BehaviorDecision`（`animationId`、`tailState`、`iconIds: string[]`、`soundId`、`durationMs`、`interruptible`、`cooldownMs`）。

**Phase A 完整 `GameCommand` 指令聯集：** `FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet`、`PokePet`、`TriggerLanding`、`ToggleCarePause`、`ClaimDailyCheckIn`、`OpenShop`、`InspectProduct`、`BuyItem`；v2.1.35 另新增 `FillBowl`（放入貓碗）與 `EmptyBowl`（倒掉貓碗），見 §8.C.4；v2.1.37 另新增 `SetHomeDoor`（家門上鎖／沒上鎖），見 §8.B.4；v2.1.41 另新增 `CleanLitterBox`（清理貓砂盆，無參數），見 §8.C.5。v2.1.42 另新增 `PlayToy`（丟玩具；回應判定與睡眠打擾扣心情皆由 Game Core 處理，§8.D「玩具」），並新增事件 `BodyLevelChanged`、`TraitRevealed`、`SleepDisturbed`。其中 `DrinkWater` 預設使用 `free_fresh_water`，與 `FeedPet`（使用乾糧／主食罐／零食）清楚分工並對齊 §8.E.2 `TC-09`。v2.1.39 起 `TriggerLanding` 新增選填欄位 `afterDrag: true`，表示玩家拖曳放下之落地（§8.B.1-C）；只在執行期使用，不寫入存檔。

| 優先級 | 狀態類別 | 觸發條件（嚴格運算符） | 行為輸出（主動畫 / 尾巴 / 圖示陣列） | 同級仲裁、持續與中斷規範 |
| :---- | :---- | :---- | :---- | :---- |
| **100** | 緊急生理求救 (`CRITICAL_NEEDS`) | `health < 30` 或 `hunger < 15` 或 `hydration < 15` | 匍匐警戒 (`crouch_alert`) 或虛弱打瞌睡，夾尾／垂尾，彈出 🏥 / 🐟 / 💧 | **同級仲裁**：`iconIds` 可同時顯示所有達標圖示；主動畫依明確清單順序 **1. `health < 30` ➔ 2. `hydration < 15` ➔ 3. `hunger < 15`** 決定。可中斷任何低優先級行為（包含 Priority 90 與 Priority 40 `eat`），持續播放至 `health >= 30 && hunger >= 15 && hydration >= 15`。 |
| **90** | 負面防禦反應 (`NEGATIVE_REACTION`) | 10 秒內 `[now - 10000, now]` `PokePet > 3` 次（第 4 次觸發），或高空掉落 `TriggerLanding`（定義為 Android 懸浮窗拖曳放開時，垂直落下距離超過螢幕高度 25% 觸發，短距離輕放不觸發） | 背對生氣 (`turn_back_angry`) 或炸毛，快速鞭打尾，彈出 💢 並哈氣 | 若同時發生，主動畫優先序為 **`LANDING > POKE`**。優先級高於 Priority 80，可暫時喚醒睡眠中的貓咪執行 `4,000 ms` 動畫。結束後進入 `15,000 ms` 互動無效冷卻期（同時限制 `PetCat` 摸頭與 `PlayWithPet` 玩耍）。撫摸／玩耍冷卻（`15,000 ms`）與 Priority 60 提醒冷卻（`60,000 ms`）各自獨立計時。冷卻期間摸頭與玩耍仍可播放互動動畫，但不給心情與積分獎勵，餵食／補水仍完全有效；冷卻期間再次 Poke 不延長冷卻時間。 |
| **80** | 生理作息睡眠 (`SLEEP_MODE`) | 本地時間 `23:00 ~ 07:00` 且無玩家主動互動 | 靠邊熟睡 (`sleep`) 或母雞蹲 (`cat_loaf`)，休眠捲曲尾，彈出 💤 | **夜間可喚醒規則**：僅能被有效的玩家數值互動指令（`FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet`）暫時喚醒並執行 Priority 40，互動結束後重新入睡；v2.1.35 起，貓依 §8.C.4 自己醒來吃喝（含睡眠中放入貓碗）亦屬可喚醒，吃完重新入睡；v2.1.42 起，睡眠中的球依 §8.D「玩具」成立時醒來玩，玩完回去睡；打擾累計達標的生氣亦可喚醒，結束後回去睡；低電量、插線充電等系統事件不喚醒睡眠。拖曳放下後依 §8.B.1-C 第 5 點短暫走動，再回到睡眠。 |
| **60** | 一般需求提醒 (`MODERATE_NEEDS`) | `hunger < 40` 或 `hydration < 40` 或 `mood < 45` | 坐下 (`sit`) 盯著玩家，尾巴慢速左右掃動，彈出 🐟 / 💧 / 🎾 | **同級仲裁**：若同時符合多個條件，`iconIds` 合併顯示所有達標提醒圖示，但主動畫只選擇最高優先項目，優先順序為：1. `hydration < 40` ➔ 2. `hunger < 40` ➔ 3. `mood < 45`。每次提醒持續 `5,000 ms`，共用冷卻 `60,000 ms`（從提醒動畫首次開始播放的時間戳 `startedAt` 起算）。 |
| **40** | 玩家主動互動 (`PLAYER_INTERACTION`) | 收到有效數值互動指令 `FeedPet`、`DrinkWater`、`PetCat` 或 `PlayWithPet` | `FeedPet` / `DrinkWater` ➔ 進食 (`eat`) 舉問號尾微顫；`PetCat` ➔ 摸頭呼嚕 (`pet`) 彈出 ❤️；`PlayWithPet` ➔ 玩耍撲抓 (`play`) 彈出 🎾 | 1. **數值與動畫解耦**：互動皆先執行 `GameCommand` 數值與積分結算，動畫中斷絕不回滾已生效之數值。2. **持續與中斷**：`pet` 持續 `1,500 ms`，`eat`（`FeedPet` 與 `DrinkWater` 共用）與 `play` 各持續 `2,000 ms`（不可被待機或 `23:00` 跨夜中斷，但可隨時被 Priority 100 緊急生理求救或 Priority 90 負面防禦中斷）。3. **夜間回歸**：若於 `23:00~07:00` 喚醒執行，動畫結束後自動返回 Priority 80 (`SLEEP_MODE`)。4. **冷卻與併發**：受 Priority 90 負面冷卻（`15,000 ms`）限制（冷卻期間摸頭／玩耍不給心情與積分）；同一 Tick 多筆指令依佇列順序執行（`FeedPet > DrinkWater > PlayWithPet > PetCat`）。 |
| **10** | 性格待機巡邏 (`IDLE_AND_PATROL`) | 無上述高優先級事件時執行 | 漫步 (`walk` + 問號尾)、母雞蹲 (`cat_loaf`)、貴妃躺 (`side_sleep`，需 `mood >= 80`)、露肚翻滾 (`belly_roll`)、奔跑追逐 (`run_chase`，結束後接 `play_pose`) 輪替，v2.1.44 起另有 §8.B.5 的自主行為；`cat_loaf` 期間可隨機附帶打哈欠 (`yawn`)（新增動作之觸發條件與時長見下方「§8.B.1-A 新增動畫觸發與時長」） | 每次 `walk` 持續 `4,000 ~ 8,000 ms`；`cat_loaf`／`side_sleep` 持續 `20,000 ~ 60,000 ms`（v2.1.44；`belly_roll`、`run_chase`、`play_pose`、`yawn` 之時長見 §8.B.1-A），可隨時被高優先級事件中斷。 |

**圖示的畫面呈現（v2.1.39 補充）：** 上表「同時顯示／合併顯示」指 `iconIds` 的內容；畫面一次只顯示一個（睡著顯示 💤，否則取 `iconIds` 第一個），貓家與桌面放養相同。桌面放養的圖示略透明、不接收觸控，不得擋住底下 App 的操作。

**貓自己吃喝的呈現（v2.1.35 新增）：** 下列演出在 App 顯示中、貓醒著時播放，不分日夜。數值結算不因動畫中斷或未播放而改變。

- **白天（`07:00~23:00`）：** 屬 Priority 10，可被較高優先級中斷。
- **夜間（`23:00~07:00`）：** 歸 Priority 80，只可被 Priority 100／90 中斷，Priority 60 不得搶佔；期間到達的有效玩家互動比照 `waking` 排隊，演出播完立即執行。貓睡著時不會邊睡邊吃：依 §8.C.4 該吃喝時先播 `waking`，再播吃喝演出，播完回到睡眠；貓當時醒著則省略 `waking`。
- 傲嬌貓吃免費乾糧時，不分日夜，先嫌棄再吃的規則（§8.C.4 第 8 點）照常適用。

| 情形 | 觸發 | `animationId` | `tailState`／`iconIds`／`soundId` | `durationMs`／`cooldownMs` |
| :---- | :---- | :---- | :---- | :---- |
| 自己吃喝 | §8.C.4 結算到吃喝；同一時間點連續多份只播一次 | `eat` | 與 `FeedPet` 的 `eat` 相同 | `2,000`／`0` |
| 不新鮮而不吃 | 需求 `<=` 開始門檻，且對應的碗有剩餘份數但新鮮度 `< 30`（食物碗與水碗皆適用）；睡眠中不觸發、不喚醒 | `sniff_and_turn_away`（未實作前回退為 `idle`） | 與 §8.B.2 第 1 點的撇頭相同，圖示 💦 | `2,000`／`10,000` |

#### 8.B.1-A 新增動畫觸發與時長（v2.1.34 動畫清單擴充）

本小節補充 Priority 表未逐列寫明的 6 個新增正式 `AnimationId`（`belly_roll`、`play_pose`、`run_chase`、`drowsy`、`yawn`、`waking`），皆由 `BehaviorEngine`（L1）決定是否輸出；位置、速度與軌跡屬 L2 物理，播放呈現屬 L3（分層見 `docs/architecture/BEHAVIOR-LAYER-CONTRACT.md`）。下表數值皆取自 Android 懸浮窗現況常數 `apps/android-vertical-slice/android/app/src/main/java/com/shinuan/vslice/overlay/DesktopBehaviorEngine.kt`（下稱 Kt）。

| `AnimationId` | 所屬 Priority | 觸發條件 | `durationMs` | 來源／備註 |
| :---- | :---- | :---- | :---- | :---- |
| `belly_roll`（露肚翻滾） | 10（待機輪替）／40（雙擊頭部） | (1) 待機輪替選項：抽中權重為 `1 × (0.5 + affection/100)`，抽樣規則見本表下方「待機抽樣規則」。(2) **雙擊頭部**（Priority 40）：摸頭後 `800 ms` 內再摸頭一次（Kt:63、:286-288）。第 1 下照常為一次 `PetCat`；第 2 下視為一次有效 `PetCat`（沿用 `PetCat` 既有數值效果、每日上限與 Priority 90 互動無效期規則，不另訂數值），動畫以 `belly_roll` 取代 `pet`。此刺激在懸浮窗、App、網頁版一致 | `4,000 ~ 7,000`（`[4000, 7000]` 均勻整數毫秒，由注入之 `RandomGenerator` 決定，Kt:476） | (1) 待機版可被高優先級事件中斷；(2) 雙擊版（Priority 40）依本小節表現欄位為不可中斷；雙擊之數值結算依 `PetCat` 規則 |
| `run_chase`（奔跑追逐） | 10（待機輪替） | 待機輪替選項，抽中權重為 `1 × (0.5 + curiosity/100)`（見本表下方「待機抽樣規則」；Kt:505-509、:483-492）。L1 僅決定「是否奔跑」；奔跑速度與軌跡屬 L2 物理，PRD 不規範 | `3,000 ~ 6,000`（均勻抽樣，Kt:485） | 結束後接續 `play_pose`（Kt:604-606） |
| `play_pose`（玩耍姿勢） | 10（接續 `run_chase`） | 僅於 `run_chase` 正常結束後接續播放；**不由 `PlayWithPet` 觸發，也不是 `play` 的別名**（`play` 為 Priority 40 玩家主動互動撲抓；二者獨立存在，依 §8.B.3 第 1 點不得互為別名） | `2,000`（Kt:49 `PLAY_POSE_SEC`） | `run_chase` 被中斷時不接續 |
| `drowsy`（打瞌睡） | 80（入睡前過場） | `23:00` 進入 `SLEEP_MODE` 時，先播 `drowsy` 再進入 `sleep`／`cat_loaf`。Kt:498-501 現況以「每 `3~5` 次自主行動」為入睡時機，與本 PRD `23:00~07:00` 作息規則不同，**以本 PRD 作息規則為準，現況觸發方式不沿用**（PO 已於 D-263-06 裁定懸浮窗改用 Game Core 規則） | `1,200`（Kt:47 `DROWSY_SEC`） | 過場動畫，非睡眠狀態；播畢進入 Priority 80 |
| `yawn`（打哈欠） | 10（`cat_loaf` 附屬隨機事件） | 僅於 `cat_loaf` 進行期間，每累計 `8,000 ms` 擲一次 `20%` 機率（Kt:44-45、:431-435）；亂數一律由注入之 `RandomGenerator` 提供 | `1,500`（Kt:46 `YAWN_SEC`） | 不改變 `cat_loaf` 之整體持續時間；`8,000 ms` 計時只在 `cat_loaf` 期間累加，離開 `cat_loaf` 時保留，下次進入 `cat_loaf` 接續累計（跨次累計；Kt:110、:372、:431-435）。v2.1.44 起單次 `cat_loaf` 為 `20,000 ~ 60,000 ms`，累計規則不變 |
| `waking`（剛醒） | 80 → 40（入睡結束過場）；接夜間自己吃喝時維持 80 | 僅作為「入睡結束」的過場：(1) 本地時間 `07:00` 自然醒時播放；(2) 夜間（`23:00~07:00`）被有效玩家互動指令（`FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet`）喚醒時，先播 `waking`，再進入該指令對應之 Priority 40 動畫；(3) 夜間依 §8.C.4 醒來吃喝時，先播 `waking`，再播 §8.B.1 的吃喝演出（v2.1.35 新增）。`PokePet` 不得叫醒（維持上方 Priority 80 列之夜間喚醒規則，本小節不改該規則）；Kt:278-281「睡眠中被點擊即醒」之現況行為不沿用 | `2,300`（Kt:48 `WAKING_EYELID_SEC` `0.8` 秒 + Kt:46 `YAWN_SEC` `1.5` 秒，Kt:400） | 數值與積分結算仍於指令當下生效（遵守「數值與動畫解耦」）；`waking` 期間到達之有效互動指令排隊，`waking` 播完立即執行，不丟棄 |

**待機抽樣規則（Priority 10）：** 先以既有 `30% + laziness×0.5%` 決定是否臥息（`cat_loaf`／`side_sleep` 既有規則不變）；未臥息時，在可用選項中按權重抽：`walk` 為 `1`、跳上其他跳台為 `2`（無可跳目標時權重 `0`；跳躍屬移動演出，L1 只決定「跳」）、`run_chase` 為 `1 × (0.5 + curiosity/100)`、`belly_roll` 為 `1 × (0.5 + affection/100)`。人格皆為 `50` 時，等於 Kotlin 現況等權比例（Kt:505-516）。亂數一律由注入之 `RandomGenerator` 提供。v2.1.44 起另加入自己玩毛線球與理毛兩個選項，以及「不連續重複」的規則，見 §8.B.5。

6 個新增動作之表現欄位（取值比照同類動作）：

| `AnimationId` | `tailState` | `iconIds` | `soundId` | `interruptible` | `cooldownMs` | 比照 |
| :---- | :---- | :---- | :---- | :----: | ----: | :---- |
| `belly_roll`（待機） | `question_mark` | `['heart']` | `purr` | `true` | `0` | `pet`／待機 |
| `belly_roll`（雙擊，Priority 40） | `question_mark` | `['heart']` | `purr` | `false` | `0` | `pet` |
| `run_chase` | `question_mark` | `[]` | `null` | `true` | `0` | `walk` |
| `play_pose` | `question_mark` | `[]` | `null` | `true` | `0` | 待機 |
| `drowsy` | `curled_sleep` | `[]` | `null` | `true` | `0` | `sleep` |
| `yawn` | `neutral` | `[]` | `null` | `true` | `0` | `cat_loaf` |
| `waking` | `neutral` | `[]` | `null` | `false` | `0` | 過場（期間互動排隊） |

補充規則：(1) 上表為 6 個新增動作之表現欄位定案值，不得由實作自行更動；(2) `drowsy`、`waking` 為過場動畫，`PetViewModel.display.isSleeping` 公式維持 `behavior.animationId === "sleep"`，兩者期間 `isSleeping` 為 `false`；(3) 哈氣不另設 `AnimationId`，沿用 Priority 90 `turn_back_angry`。

**心情愛心（v2.1.39 新增）：** 貓醒著、處於 Priority 10 待機、`mood >= 70`、本地時間 `07:00~23:00` 且沒有其他圖示時，以 `30` 秒為一段（`slot = floor(unixMs / 30_000)`），每段有 `1/6` 機率在該段開頭顯示 ❤️ `2,000 ms`（平均約 3 分鐘一次）。貓家（手機、網頁）與桌面放養一致。只改圖示：不改動畫、聲音、數值與積分，圖示出現與消失時貓的動作不得從頭重播，也不寫入 `BehaviorDecision`。亂數以 `${seed}:heart:v1:${slot}` 獨立產生，不消耗其他亂數序列。

#### 8.B.1-B 移動演出（Movement Presentation，非 AnimationId）

以下 6 項為貓移動時的**移動演出**，屬 L2 物理（狀態與時序）與 L3 播放（顯示），**不是** `AnimationId`、不經 `BehaviorEngine` 輸出、不進入 `BehaviorDecision`，亦不計入 §8.B.3 動畫資產矩陣支數：

| 移動演出 | 說明 | 參考現況 |
| :---- | :---- | :---- |
| `jump_prep` | 跳上跳台前的蓄力姿勢 | Kt:59、:526-537（`220 ms`，PerchGrid.kt:45） |
| `jump_air` | 跳躍空中弧線姿勢 | Kt:60、:609-650 |
| `land_squash` | 跳躍或落下著地的壓縮姿勢 | Kt:61、:562-564（`420 ms`，PerchGrid.kt:46） |
| `turn_to_side` | 走路前由正面轉為側面：原地轉為側面、站穩 | 兩段依序 `450`／`150 ms`，共 `600 ms`，期間不移動 |
| `side_walk` | 側面走路循環；步伐快慢依實際移動速度調整 | 移動速度與走路總時間沿用既有規則 |
| `turn_to_front` | 走路停下後由側面原地轉回正面 | `450 ms`，期間不移動 |

規則：(1) 「是否跳躍」由 L1 決定，蓄力、弧線與落地時序由 L2 產生，L3 負責播放；(2) `land_squash` 不得與 §8.B.3 之 `landing`（`TriggerLanding` 之高空掉落反應，Priority 90）混用或互為別名；(3) `drag`（拎起）與 `drop`（掉落）維持既有 `AnimationId`，但拖曳與放手期間之畫面由 L3 播放層覆蓋顯示（純映射），**放手後以「落地」事件交給 L1 決定後續反應**（PO 裁定 D-263-16）；玩家拖曳放下之落地須與跳躍落地、平台消失等區分，並適用 §8.B.1-C；`drag`／`drop` 不由 `BehaviorEngine` 輸出。

(4) **側面走路：** `walk` 之移動以側面呈現，適用於手機首頁、網頁首頁與 Android 桌面放養（含斷線時的簡易模式）；`run_chase` 維持正面。`AnimationId` 仍為 `walk`，不新增 L1 規則、機率或時長，轉身時間計入既有走路時間。

(5) **折返：** 走到平台邊時，依序原地轉回正面 `450 ms`、原地轉向另一側 `450 ms`，共 `900 ms`，全程腳不離地，之後往回走。

(6) **起步方向：** 抽到的方向已無可走距離、而另一側可走時，直接朝另一側。亂數抽取次數與順序不變。

(7) **延續與停止：** 走路中再次決定走路時延續側走。換成其他動作時，先減速、轉回正面再開始；若轉向側面尚未完成，直接回到正面。點擊、拖曳、睡覺、哈氣、平台消失時立即停止側走，不等轉身播完。

(8) **不側走的情況：** 側面圖無法使用時，維持正面走路。開啟「減少動態」時不走路，只換靜止姿勢（v2.1.45，§8.B.5 第 1 點）。兩者皆不得因此顯示錯誤或中止放養。

(9) **外觀：** 側面須與正面為同一隻貓：花色、鼻色、體型、毛長與左右眼顏色不得因朝向改變。轉身為原地動作，全程腳不離地，不得抬高貓、不得壓扁彈跳或揚塵，不改變貓的位置，也不觸發跳躍或落地事件。

#### 8.B.1-C 放下後的行為（v2.1.39 新增）

適用於手機首頁、網頁首頁與 Android 桌面放養。跳躍落地、啟動落下、旋轉螢幕與平台消失不適用。

1. 白天（`07:00~23:00`）玩家拖曳放下並著地後（不論高度），依序：原地站立 `1,500 ms` → 走路 `4,000 ~ 6,000 ms`（不能走時維持站立）→ 恢復待機抽樣。
2. 著地起 `20,000 ms` 內，待機抽樣不得選出 `cat_loaf`、`side_sleep`、`belly_roll`，也不觸發 `yawn`。
3. 高處放下（僅 Android 桌面放養，門檻見 §8.B.1 Priority 90；貓家放下不觸發生氣）：先照 Priority 90 播 `4,000 ms`，結束後再套用第 1、2 點（夜間套用第 5 點），`20,000 ms` 自生氣結束起算。
4. Priority 100、90、一般需求提醒與玩家互動照原規則搶佔。
5. 夜間（`23:00~07:00`）：站立 `1,500 ms`、走路 `4,000 ms`（不能走時維持站立）後回到 `sleep`；不播 `waking`，不視為喚醒互動，不給數值與積分。
6. 期間再次被拎起放下，重新起算。

### 8.B.2 性格與小怪癖干預公式（含 Phase A MVP 小怪癖白名單）

1. **傲嬌先拒後吃 (`basePersonality.tsundere >= 70`)：** 使用免費基礎乾糧 (`free_basic_kibble`) 時，有 45% 機率先播放撇頭嫌棄 (`sniff_and_turn_away` + 💦 圖示，持續 `2,000 ms`)，隨後自動接續 `eat` 進食；使用主食罐或零食則直接進食。
2. **慵懶臥息比例 (`basePersonality.laziness`)：** 待機狀態下選擇「母雞蹲或貴妃躺」的基礎機率為 `30% + (laziness * 0.5)%`。
3. **Phase A MVP 小怪癖白名單（`QuirkId`，共 4 款，嚴格只影響行為機率並 Clamp 於 `[0.05, 0.95]`）：**

| QuirkId | 名稱 | 修飾型別 | 數值 | 影響行為 |
| :---- | :---- | :---- | :---- | :---- |
| `cursor_hunter` | 追游標獵手 | `additiveProbabilityModifier` | `+0.30` | 點房間地板空白處時，走到該位置之基礎機率（20%）加 30 個百分點，變為 50%（§8.B.5 第 8 點） |
| `sun_bather` | 曬太陽愛好者 | `multiplicativeWeightModifier` | `1.3` | 日間（`07:00~23:00`）待機選擇母雞蹲／貴妃躺之權重乘以 1.3 倍 |
| `treat_lover` | 零食小老饕 | `multiplicativeWeightModifier` | `1.25` | 倒飼料後 `5` 分鐘內，主動撒嬌之機率乘以 1.25 倍（v2.1.44；不改變任何回復數值）；倒飼料時必定跑到碗旁看（§8.B.5 第 8 點） |
| `shy_observer` | 害羞觀察家 | `additiveProbabilityModifier` | `-0.15` | 主動撒嬌之機率減少 15 個百分點，且停在旁邊看，不走到前面（v2.1.44，§8.B.5 第 8 點） |

### 8.B.3 動畫資產矩陣分級 (Animation Asset Matrix)

1. **【唯一 AnimationId 規範】** `BehaviorEngine`、`PetViewModel` 與本動畫資產矩陣全專案強制使用同一組正式 `AnimationId`，不另設別名。
2. **Phase B 必備核心動畫 (P0-B，共 6 支，對應第 7 章 Phase B 最少必要動畫)：** `idle`（待機）、`walk`（漫步）、`sit`（坐下）、`sleep`（熟睡）、`eat`（進食）、`pet`（被摸呼嚕）。
3. **Phase C 必備核心動畫 (P0-C，共 2 支，Phase B 不要求實作)：** `cat_loaf`（母雞蹲／趴臥；Phase B 尚未實作前於待機與夜間模式回退播放 `sit` 或 `idle`）、`play`（玩耍；Phase B 尚未實作前於互動回饋回退播放 `pet` 或 `idle`）。
4. **Phase C 進階體驗動畫 (P1，共 13 支)：** `drag`（Android 拎起）、`drop`（掉落）、`landing`（落地）、`turn_back_angry`（生氣）、`sniff_and_turn_away`（挑食撇頭）、`crouch_alert`（虛弱匍匐）、`side_sleep`（貴妃躺，`mood >= 80` 待機動作；尚未實作前於待機輪替回退播放 `cat_loaf` 或 `idle`）、`belly_roll`（露肚翻滾）、`play_pose`（奔跑追逐後的玩耍姿勢）、`run_chase`（奔跑追逐）、`drowsy`（入睡前打瞌睡過場）、`yawn`（母雞蹲期間打哈欠）、`waking`（入睡結束過場：`07:00` 自然醒、被有效互動指令喚醒，或夜間依 §8.C.4 醒來吃喝）。其中 `drag`（拎起）與 `drop`（掉落）由 L3 播放層覆蓋顯示，不由 `BehaviorEngine` 輸出（見 §8.B.1-B）；新增 6 支之觸發條件與時長見 §8.B.1-A。P0-B 6 支 + P0-C 2 支 + P1 13 支，共 21 支正式 `AnimationId`；v2.1.44 另新增 `nap`（白天打盹）、`stretch`（伸懶腰）、`groom`（理毛，含洗臉、舔胸口、抬後腿三種姿勢）3 支，合計 24 支（§8.B.5）。跳躍蓄力、空中、落地壓縮、轉為側面、側面走路與轉回正面屬「移動演出」，不計入支數（見 §8.B.1-B）。

### 8.B.4 家門、自己出門與回家（v2.1.37 新增，僅 Android）

1. **家門：** 分為「上鎖」與「沒上鎖」，預設上鎖，由玩家以 `SetHomeDoor { locked }` 切換。上鎖是只進不出的貓門：只擋貓自己出門，不擋回家，也不影響玩家手動放養、叫牠回家，或貓在家裡吃喝。放養中貓門同樣可以點擊切換上鎖／沒上鎖，無障礙名稱同步更新（v2.1.42）。切換家門不改變貓目前的位置，不計玩家互動，也不喚醒貓。
2. **判定時機：** 以 30 分鐘為一個時段，`slot = floor(unixMs / 1_800_000)`。沒上鎖且貓在家時，於下列時刻判定；同一時段最多一次（第 6 點的再出門不在此限）：
   - App 由前景進入背景時；
   - App 在背景仍在執行，且進入新的時段時。

   App 在前景時不判定。App 已被系統或玩家關閉時不判定，之後也不補做；不得為此增加背景常駐服務或定時喚醒（§9.2）。

   每次判定依序為：(1) 時鐘回撥（`now < lastSimulatedAt`）時不判定，`lastCheckedSlot` 不變；(2) 依 §8.C.1 推進到當下，期間在家的吃喝照常結算，不算「回家吃喝」；(3) `slot <= lastCheckedSlot` 時不判定（`null` 視為未判定過）；(4) 以推進後的狀態檢查第 3 點，再依第 4 點計算。
3. **不能出門的情況：** 下列任一成立時不判定，也不用掉該時段：
   - 家門上鎖、未取得懸浮窗權限，或 Care Pause 中；
   - 生病（`recoveryState !== "NORMAL"` 或 `health <= 40`）；
   - 餓了或渴了（v2.1.42 修訂）：`hunger` 或 `hydration` 任一 `< 40`；或該項已到該貓當下適用的開始門檻（`<=`，§8.C.4），且對應的碗有剩餘份數且新鮮度 `>= 30`（有東西可吃喝）。

   深夜不受限制，機率與白天相同。
4. **機率：** 使用目前的 `basePersonality` 與 `mood`，單位為機率（`0.01` 即 1%）：

```text
moodAdj  = +0.05（mood >= 70）；0（40 <= mood < 70）；-0.05（mood < 40）
pNature  = clamp(0.08 + 0.0025 × curiosity − 0.0015 × laziness + moodAdj, 0.05, 0.95)
pWhim    = 0.03 + 0.0005 × curiosity
基礎機率  = 1 − (1 − pNature) × (1 − pWhim)
出門機率  = 2 × 基礎機率
出門      = r1 < 出門機率
```

   - `pNature` 為個性傾向；`pWhim` 為「突發奇想」，任何貓都可能發生，越好奇越常發生，不受慵懶與心情影響。
   - `r1` 取自以 `${seed}:outing:v1:${slot}` 經 FNV-1a 32-bit 雜湊初始化的獨立 `mulberry32-v1` 第一個值。**不得消耗**遺傳、小怪癖或行為決策的亂數序列。
   - 突發奇想不是小怪癖，不列入 `QuirkId` 白名單，也不顯示在領養預覽。

| 品種天性範例（`mood >= 70`） | 好奇／慵懶 | `pNature` | `pWhim` | 基礎機率 | 出門機率 |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 曼赤肯 | 85／45 | `0.2750` | `0.0725` | `0.3275625` | `0.655125` |
| 布偶貓 | 50／75 | `0.1425` | `0.0550` | `0.1896625` | `0.379325` |
| 英國短毛貓 | 40／85 | `0.1025` | `0.0500` | `0.1473750` | `0.294750` |

5. **出門：** 判定成立即比照玩家按「放養到桌面」啟動懸浮窗，並顯示同一則可「叫牠回家」的通知。系統拒絕從背景啟動時，貓留在家裡，不提示錯誤，該時段視為已用掉。出門不改變數值與作息；深夜到了桌面照 Priority 80 睡覺。
6. **回家吃喝：** 不論家門是否上鎖、由誰放養，放養中依 §8.C.4 結算到自己吃喝時（含玩家放入貓碗當下的吃喝），貓即回家：桌面的貓離開畫面、懸浮窗服務結束，貓改在家裡。
   - 開始門檻、份數、數值與時間點一律依 §8.C.4，不因貓在桌面而延後或改變；回家只是呈現，動畫中斷或未播放不影響結算。
   - 玩家正在觸碰或拖曳，或正在播放 Priority 90（固定 `4,000 ms`）時，待其結束後再離開畫面。Priority 100 沒有固定時長，不延後回家；回到家後照 Priority 100 繼續求救。
   - 碗是空的或不新鮮時不回家，依 Priority 60／100 在桌面提醒玩家。
   - 吃完後，家門上鎖則留在家裡。沒上鎖時，停留一段隨機分鐘數（v2.1.42，取代原本約 `60` 秒）後直接再出門。分鐘數依目前 `basePersonality` 的 `curiosity − laziness`：`>= 20` 為 `3～10`、`<= −20` 為 `10～30`、其餘 `5～20`，於範圍內均勻分布；以 `${seed}:home-stay:v1:${回家時間}` 初始化獨立亂數，不得消耗其他亂數序列。停留時間自回家的時間點起算，以毫秒連續取值。再出門時不擲機率、不看時段是否已用掉；仍須通過第 3 點（任一成立就留在家，之後照時段判定）。屆時 App 在前景則不出門，改於下次進入背景時檢查一次。App 已被系統或玩家關閉時不補做；不得為此增加背景常駐服務或定時喚醒（§9.2）。深夜照常。系統拒絕從背景啟動時，貓留在家裡，不重試。
7. **用掉時段：** 完成一次判定（不論結果）時，目標值為當下的 `slot`；回家吃喝時，為實際離開畫面當下的 `slot`；玩家叫牠回家時，為 `slot + 1`，即叫回當下與下一個時段都不判定，最早在 `slot + 2` 開始時才判定，因此至少隔 30 分鐘（例：12:29 叫回，12:30 起的時段不判定，最早 13:00）。`lastCheckedSlot` 只往大更新，取原值與目標值的較大者（原值為 `null` 時取目標值）。時鐘回撥時不修正 `lastCheckedSlot`，比照 §10.2 等裝置時間恢復；待 `now >= lastSimulatedAt` 且 `slot > lastCheckedSlot` 後才恢復判定。第 6 點的再出門不屬時段判定，不看也不另外用掉時段；玩家叫牠回家不會觸發再出門。
8. **積分與紀錄：** 自己出門與回家不給積分、不計照顧紀錄，也不影響個性養成。
9. **開著 App 時（v2.1.42 新增）：** 放養中 App 進入前景時收起桌面的貓：不結束放養、不改變在家／外出狀態、不觸發回家。App 離開前景後，貓在原位置恢復。App 在前景時首頁不畫貓，顯示「牠在手機桌面玩」。叫牠回家、停止放養、權限收回與程序重啟照原規則。
10. **回家紀錄與通知（v2.1.42 新增）：** 貓回家一律記入貓咪日記（§8.D.1）。只有貓自己回家吃喝且 App 不在前景時，已有通知權限者另發一則一般通知，本地 `23:00～07:00` 靜音；不為此新增權限詢問。玩家叫回與回來玩球只記日記。

### 8.B.5 自主行為（v2.1.44 新增）

適用於手機首頁、網頁首頁與 Android 桌面放養；第 7 點的回家玩球僅 Android。

1. **共通規則：**
   - 皆屬 Priority 10。只在貓醒著、沒有較高優先級行為，且不在 §8.B.1-C 放下後的站立與走路期間時開始；可隨時被較高優先級、玩家互動與拖曳中斷，中斷後不補做。
   - 本地 `23:00~07:00` 不開始任何自主行為；第 9 點自然醒的伸懶腰不受影響。
   - 「餓、渴或不舒服」指符合 Priority 100 或 Priority 60 的飽食、水分條件，或生病（`recoveryState !== "NORMAL"` 或 `health <= 40`）。
   - 自主行為本身不改變需求、心情、健康、積分、照顧紀錄與個性養成，也不發出聲音。
   - 冷卻與次數放在執行期記憶體，不寫入存檔，重開 App 重算；第 7 點的當日次數例外，存在裝置的獨立鍵。
   - 待機抽樣沿用既有注入的 `RandomGenerator`。下列標有種子者，各以獨立的 `mulberry32-v1` 抽 1 次，不消耗其他亂數序列。
   - 開啟「減少動態」時不走動、不奔跑，只換靜止姿勢；一般散步（`walk`）也包含在內，首頁與桌面放養都適用（v2.1.45）。放下後的走路依 §8.B.1-C「不能走時維持站立」。

2. **待機的前後關聯：**
   - 臥息（`cat_loaf`、`side_sleep`）結束後，下一個動作不得再是臥息；其他動作也不得連續抽到同一個。
   - `run_chase` 結束後 `120,000 ms` 內權重為 `0`。
   - 吃完飼料後 `50%` 先洗臉（第 10 點），再以 `80%` 機率臥息；餵食、倒飼料與自己吃都適用，只喝水不適用。

3. **白天打盹（`nap`）：**
   - 每次臥息自然結束時判定，`p = 0.15 + 0.002 × laziness`；持續 `120,000 ~ 300,000 ms`。醒來後 `20` 分鐘內不再判定；App 進入前景後 `30` 秒內不得睡著。
   - 餓、渴或不舒服時不打盹；打盹中變成餓、渴或不舒服，或到了自己吃喝的時機，即醒來。
   - 摸、戳、餵食、倒飼料或水、拿玩具、拖曳都會讓牠醒來並直接反應：不播 `waking`、不提示要先叫醒牠、不扣心情，玩具採「在家醒著」的機率，不計睡眠打擾。戳貓照 §8.B.1 Priority 90 計次。
   - 不算睡眠：`isSleeping` 為 `false`，不顯示 💤，房間不變暗。到了 `23:00` 直接接 `sleep`。

4. **自己玩毛線球：**
   - 待機抽樣的選項，權重 `1 × (0.5 + curiosity/100)`。貓先走到球旁：`20%` 看 `3,000 ms` 後走開，`80%` 玩 `8,000 ~ 15,000 ms`（動畫沿用 `play`）。
   - `10` 分鐘內玩滿 `2` 次後，`30` 分鐘內權重為 `0`；只看不玩不計次。
   - 不執行 `PlayWithPet`、不加心情與積分、不計陪玩，也不影響玩家丟玩具的回應機率與次數。逗貓棒不會自己玩。桌面放養時沒有毛線球，權重為 `0`。

5. **主動撒嬌：**
   - 以 `120,000 ms` 為一段（`slot = floor(unixMs / 120_000)`）判定一次，`p = 0.25 + 0.0035 × affection`，種子 `${seed}:beg:v1:${slot}`。`mood >= 45`，且不餓、不渴、沒有不舒服、不在打盹時才判定。
   - Priority 90 的生氣動作結束後，`120,000 + 1,800 × tsundere` 毫秒內不判定，也不用掉時段：`tsundere` 為 `0`、`50`、`100` 時分別為 `2`、`3.5`、`5` 分鐘（v2.1.45）。
   - 成立時走到畫面前方中央坐下（`sit`），看著玩家 `10,000 ms`；期間生效的 `PetCat` 照原規則結算並冒 ❤️ 與呼嚕。桌面放養時就地坐下看著玩家。

6. **偶爾不想理你：**
   - 收到 `PetCat` 時判定，`p = 0.03 + 0.0009 × tsundere`，種子 `${seed}:ignore:v1:${now}`。成立時以撇頭（`sniff_and_turn_away`，不顯示圖示）`2,000 ms` 後走開取代 `pet` 動畫；`PetCat` 的心情、積分與照顧紀錄照給，不扣分。
   - 下列任一成立時不判定：距上次不到 `10` 分鐘；上次之後還沒有主動撒嬌過；App 進入前景後的第一次 `PetCat`；正在撒嬌；餓、渴或不舒服；夜間；Priority 90 的互動無效期。執行期記憶體重算後，第一次也須先撒嬌過。

7. **最愛的位置與自己回家玩球：**
   - 每隻貓有一個最愛的位置，依目前 `basePersonality` 最高的一項：好奇為窗台、傲嬌為層板、慵懶為碗旁、親人為門邊；同分依 §3.3 第 1 點的排序。`sun_bather` 在 `07:00~23:00` 一律為窗台。臥息前 `50%` 機率先過去；到不了時就地臥息。網頁沒有貓門，門邊指同一塊地板。
   - 桌面放養沒有家具，改為偏好畫面左側或右側其中一邊，以種子 `${seed}:desk-side:v1` 決定，各 `50%`。
   - **自己回家玩球（僅 Android）：** 放養中以 `30` 分鐘為一段（`slot = floor(unixMs / 1_800_000)`）判定一次，`p = 0.05 + 0.001 × curiosity`，種子 `${seed}:home-toy:v1:${slot}`。家門沒上鎖、本地 `07:00~23:00`、不餓、不渴、沒有不舒服、未在 Care Pause、App 不在前景、玩家沒有正在碰牠時才判定；依第 1 點，生氣、回應玩家等較高優先級行為、打盹，以及放下後的站立與走路期間不判定、不計次，結束後仍在同一段時照常判定（v2.1.45 補充說明）；每個本地日期最多成立 `2` 次。成立則回家並視為自己玩了一次毛線球，`PetReturnedHome` 原因為 `self_toy`，記入日記、不發通知；之後依 §8.B.4 第 6 點停留再出門。出門時段的使用規則比照回家吃喝。App 已被關閉時不判定、不補做，不新增背景常駐或定時喚醒。

8. **三種小怪癖的行為：**
   - **追游標（`cursor_hunter`）：** 玩家點貓家地板空白處時判定，基礎 `20%`，持有者 `50%`；成立時走到該位置。開著選單或面板時的點擊不算。桌面放養不適用。
   - **小老饕（`treat_lover`）：** 生效的食物 `FillBowl` 當下貓不吃時，`20%` 機率跑到碗旁坐著看 `5,000 ms`，持有者必定（不套用 `0.95` 上限）；`5` 分鐘內持有者的撒嬌機率 `× 1.25`。桌面放養不適用。
   - **害羞（`shy_observer`）：** 撒嬌機率 `−0.15`，成立時停在畫面旁邊坐下看著玩家。
   - 撒嬌機率依 §3.2 先加後乘再 Clamp 於 `[0.05, 0.95]`。
   - **揭露：** 持有者第一次出現該怪癖的行為時揭露。沒有該怪癖的貓做出同樣動作時不揭露。

9. **伸懶腰（`stretch`，`1,500 ms`）：** 打盹自然結束與 `07:00` 自然醒後必定一次（後者接在 `waking` 之後）；一般臥息自然結束且沒有打盹時 `30%`。取代原本待機滿 `60` 秒自動播放的方式。

10. **理毛（`groom`，`10,000 ~ 20,000 ms`）：**
    - 觸發：待機抽樣的選項，權重 `1`；吃完飼料後 `50%`，固定為洗臉；打盹醒來並伸完懶腰後 `50%`。
    - 姿勢：洗臉 `50%`、舔胸口 `35%`、抬後腿 `15%`。結束後 `180,000 ms` 內不再理毛，吃完後的洗臉也受此限制。
    - 餓、渴或不舒服時不理毛。

表現欄位：`nap` 為 `curled_sleep`，`stretch`、`groom` 為 `neutral`；三者 `iconIds` 為 `[]`、`soundId` 為 `null`、`interruptible` 為 `true`、`cooldownMs` 為 `0`。心情愛心（§8.B.1）在打盹時不顯示。

---

## 8.C 經濟系統與數值平衡表 (Economy & TimeEngine Spec)

### 8.C.1 時間步進計算順序與日夜區段公式 (TimeEngine Math)

**【指令與時間模擬執行順序 (P1-4)】**  
所有具有遊戲數值效果的 `GameCommand`（如 `FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet` 等）在執行前，必須先呼叫 `TimeEngine.advanceTo(commandTimestamp)` 將遊戲狀態推進至該指令的有效時間點，再執行指令並套用數值變化。每次會改變 `Hunger`、`Hydration`、`Mood` 或 `Health` 的 `GameCommand` 完成數值結算後，必須立即於該 `GameCommand` 的時間戳 (`commandTimestamp`) 重新評估相關狀態機條件（包含 `NORMAL ➔ CRITICAL`、`CRITICAL ➔ RECOVERY_BOOST` 啟動、`RECOVERY_BOOST` 中斷與恢復、`NATURAL_RECOVERY` 恢復條件判斷，以及 `Health >= 100` 時的 `NORMAL` 重置與 `recoveryBoostAccumulatedHours` 歸零）；若符合轉換條件，轉換時間即為該 `commandTimestamp`，嚴禁延遲至下一個 `SimulationStep`。

**【本地時間計算基準】**  
`TimeEngine` 計算本地時段（`07:00` / `23:00`）與本地日期（`YYYY-MM-DD`）時，一律以注入 `Clock.getTimezoneOffsetMinutes()` 換算（`localMs = utcMs + timezoneOffsetMinutes * 60_000`，以 UTC 日曆欄位讀取），嚴禁呼叫執行主機之本機時區 API。

**【連續閾值交點切割與時間區段計算 (Threshold Crossing Split)】**  
為確保「一次補算 24 小時」與「任意時間點插入 `GameCommand` 分段補算」的最終結果一致，數值誤差小於 `1e-9`，`TimeEngine` 每次 `advanceTo(now)` 除按 `0.25` 小時（15 分鐘）基礎步長步進外，在推進時間區間 `[t_start, t_end]` 時，遇到以下任一狀態變化事件，必須建立精確交點切割 (Exact Boundary / Threshold Crossing Split)：

1. 日夜時段邊界（每日本地 `07:00` 與 `23:00`）。
2. 需求與健康狀態機門檻交點：`Hunger = 20`、`Hydration = 20`（扣血／額外懲罰門檻）、`Hunger = 50`、`Hydration = 50`（`RECOVERY_BOOST` 門檻）、`Hunger = 60`、`Hydration = 60`、`Mood = 70`（`NATURAL_RECOVERY` 滿速門檻）、`Mood = 40`（`NATURAL_RECOVERY` 半速／低心情門檻）、`Mood = 20`（嚴重低心情門檻）、`Health = 10`（飢餓／缺水 Health 保護下限）、`Health = 40`（`CRITICAL` / `MoodHealthPenalty` 安全地板門檻）與 `Health = 100`（滿血完成門檻）。當 `Health > 10` 且扣血速率為負時，必須計算 `Health = 10` 之精確交點；抵達 `Health = 10` 後，飢餓／缺水扣血速率立即歸零（`0/hr`），且後續區段不得使 Health 低於 `10`。
   - **Signed Rate Threshold Crossing（帶正負號速率交點算式）：** 交點計算統一使用帶正負號的 `ratePerHour`（數值下降時 `ratePerHour < 0`；數值上升時 `ratePerHour > 0`；`ratePerHour = 0` 時不存在由該區段速率產生的交點），交點時間戳公式為 `t_cross = t_start + ((targetThreshold - currentValue) / ratePerHour) * 3_600_000`。只有當交點時間位於目前模擬區段內，且數值確實朝向該門檻移動時，才建立切割事件；當速率為 0、交點位於區段之外，或數值遠離門檻時，不得建立無效交點。所有交點仍須符合 `TimeEngine` 的精度要求，最終分段模擬結果誤差 `< 1e-9`。
   - **交點有效性與零時間事件過濾：** 數值門檻比較與時間戳去重之容差常數必須集中定義於核心共用常數模組（如 `packages/game-core` 之 `TIME_ENGINE_CONSTANTS`），嚴禁各模組自行設定不同容差：數值門檻比較統一採用 `VALUE_EPSILON = 1e-9`，時間戳事件去重統一採用 `TIME_EPSILON_MS = 1e-3`（1 微秒，大於 IEEE 754 雙精度浮點於 Unix ms 時間戳量級之機器誤差）。建立 Threshold Crossing Event 時，除上述條件外，必須同時符合：(1) `Math.abs(currentValue - targetThreshold) > VALUE_EPSILON`（數值已在 `VALUE_EPSILON` 範圍內等於門檻時不建立交點）；(2) `t_cross` 必須嚴格大於 `t_start + TIME_EPSILON_MS` 且小於或等於 `t_end`（`t_start + TIME_EPSILON_MS < t_cross <= t_end`）；(3) 若計算結果與已處理事件時間差小於或等於 `TIME_EPSILON_MS`（`Math.abs(t_cross - t_existing) <= TIME_EPSILON_MS`），必須合併或忽略重複事件，不得重複建立零時間區段；(4) 交點處理完成後，必須立即更新目前數值與事件狀態，避免下一次迭代再次觸發相同交點。
3. 剩餘 Boost 額度耗盡時間點：`t_boost_end = t_start + (2.0 - recoveryBoostAccumulatedHours) * 3_600_000`。
4. 低心情門檻與持續時間到期交點：`Mood = 40`、`Mood = 20` 穿越交點，以及 `below40Hours` 累計滿 `72.0` 小時、`below20Hours` 累計滿 `48.0` 小時的精確時間交點。
5. 玩家數值 `GameCommand` 發生時間與 Care Pause 啟用／解除時間。
6. 貓碗事件（v2.1.35 新增，僅於對應的碗有剩餘份數時建立）：`hunger`／`hydration` 抵達當下適用的開始門檻（`60`、`70` 或 `75`，v2.1.42 修訂）、`health` 抵達 `40`，以及碗內新鮮度抵達 `70` 與 `30` 的時間點。新鮮度的門檻比較同樣採 `VALUE_EPSILON`，與 `30` 相差在容差內視為 `30`（可以吃）。於交點依 §8.C.4 立即結算吃喝，再重新評估健康狀態機。
7. 貓砂盆事件（v2.1.41 新增）：`litterBox.pending` 各筆的 `dueAt`，模擬時間到達（含相等）時依 §8.C.5 移入貓砂盆；此事件不影響需求、健康與健康狀態機。

當執行數值 `GameCommand` 時，直接推進至 `commandTimestamp` 並按實際經過小時數 (`actualHours = segmentMs / 3_600_000`) 結算，更新 `lastSimulatedAt`。

**每時間區段計算順序：**

1. **步驟 1（判定區段時段係數）：** 若該區段之起始本地時間落於 `07:00 ~ 23:00`，時段係數 `periodFactor = 1.0`；若落於 `23:00 ~ 07:00`，`periodFactor = 0.3`。
2. **步驟 2（更新 `hunger` 與 `hydration`）：**
   - `hunger` 扣除 `4.0 * periodFactor * actualHours`（最低 `0`）。
   - `hydration` 扣除 `4.0 * periodFactor * actualHours`（最低 `0`；日間 `-4.0/hr`、夜間 `-1.2/hr`，每日 24 小時基礎總衰退 `73.6`，與 `Hunger` 一致，避免每日一次登入因 100 上限截斷而每日固定缺水扣血）。
3. **步驟 3（更新 `mood` 與低需求額外懲罰 - P0-1）：**
   - 基礎心情扣除 **`1.25 * periodFactor * actualHours`**（日間每小時 `-1.25`，夜間每小時 `-0.375`；每日 24 小時基礎心情總衰退為 `23.0`）。
   - 若步驟 2 更新後之 `hunger < 20` 或 `hydration < 20`，額外心情懲罰亦乘以時段係數，扣除 `1.5 * periodFactor * actualHours`（最低 `0`）。
4. **步驟 4（決定飢餓／缺水 Health 扣血速率 `starvationHealthRate` — 保護下限 `10`）：** 本步驟僅判定該時間區段內之飢餓／缺水扣血速率，**不得在步驟 4.5 判定前先行修改 `health`**：若該區段滿足 `hunger < 20` 或 `hydration < 20`（且 `health > 10`），則 `starvationHealthRate = -2.0/hr`（不受夜間係數減免，最低保護下限為 `10`）；當 `health` 精確抵達 `10` 時，`starvationHealthRate` 立即歸零為 `0/hr`，後續區段不得使 `health` 低於 `10`；未滿足條件時亦為 `0/hr`。
5. **步驟 4.5（決定獨立低心情健康懲罰速率 `moodHealthRate` 並與步驟 4 合併結算 — C. 混合模式，保護地板 `40`）：** 短期缺少陪伴僅降低 `Mood`，不影響 `Health`；唯有連續低心情達標才啟動極緩慢扣血，且與步驟 4 視為同一時間區段內之獨立速率合併結算，各自保留保護下限（飢餓／缺水最低 `10`；低心情最低 `40`）。`TimeEngine` 必須於 `below40Hours = 72.0` 與 `below20Hours = 48.0` 精確交點切割時間區段，不得先累加整個 0.25 小時步長再將整段時間套用扣血；僅從精確跨越門檻（嚴格 `> 72.0` 或 `> 48.0`）之後的時間區段起套用對應扣血速率：
   - **`Mood >= 40`：** 健康無影響（`moodHealthRate = 0/hr`），立即重置 `below40Hours = 0` 與 `below20Hours = 0`。
   - **`Mood 20 ~ 39`：** 累加 `below40Hours += actualHours`（同時重置 `below20Hours = 0`）；當 `below40Hours > 72.0` 時，超出 `72.0` 小時的部分 `moodHealthRate = -0.05/hr`（不受夜間係數減免），否則 `moodHealthRate = 0/hr`。
   - **`Mood 0 ~ 19`：** 同時累加 `below40Hours += actualHours` 與 `below20Hours += actualHours`：
     - 若 `below20Hours > 48.0`：`moodHealthRate = -0.1/hr`（取代 `-0.05/hr`，不得疊加，不受夜間係數減免）。
     - 若 `below20Hours <= 48.0` 且 `below40Hours > 72.0`：`moodHealthRate = -0.05/hr`（不受夜間係數減免）。
     - 其他情況（`below20Hours <= 48.0` 且 `below40Hours <= 72.0`）：`moodHealthRate = 0/hr`。
   - **合併速率結算與 `Health = 40` / `Health = 10` 精確交點切割：** 當區段起點 `health > 40` 時，該區段之 Health 總扣血速率為 **`totalHealthPenaltyRate = starvationHealthRate + moodHealthRate`**（例如同時滿足飢餓與 `below20Hours > 48.0` 時為 `-2.0 + (-0.1) = -2.1/hr`）。`TimeEngine` 必須依 Signed Rate Threshold Crossing 以 `totalHealthPenaltyRate` 精確切割 `Health = 40` 交點，確保兩種扣血共同作用直至 `health` 精確抵達 `40.0`。當 `10 < health <= 40` 時，`MoodHealthPenalty` 立即停止（`moodHealthRate` 強制為 `0/hr`，絕不因低心情而將寵物推入 `CRITICAL < 40` 或死亡），僅保留 `starvationHealthRate`（若滿足飢餓／缺水則維持 `-2.0/hr`），並精確切割至保護下限 `Health = 10`；抵達 `Health = 10` 交點後，飢餓／缺水扣血速率立即歸零（`totalHealthPenaltyRate = 0/hr`），後續區段不得使 `health` 低於 `10`（最終 `health = Math.max(10, health + totalHealthPenaltyRate * actualHours)`；若僅有低心情扣血且 `starvationHealthRate === 0`，則 `health` 嚴格受 `40` 地板保護不得低於 `40`）。
6. **步驟 5（執行健康救援狀態機 Recovery State Machine - P0-2, P0-4, P1-6）：**
   1. **`NORMAL ➔ CRITICAL`：** 當 `health < 40` 時觸發一次轉換，僅在此轉換瞬間執行 `recoveryBoostAccumulatedHours = 0`。
   2. **`CRITICAL ➔ RECOVERY_BOOST`：** 處於 `CRITICAL` 狀態下，當滿足 `hunger >= 50 && hydration >= 50` 且 `recoveryBoostAccumulatedHours < 2.0` 時轉入，每小時恢復 `+10.0 health`（按 `actualHours` 計算），並累加 `recoveryBoostAccumulatedHours += actualHours`（上限 `2.0`）。
   3. **`RECOVERY_BOOST` 中斷與額度耗盡轉換：** 若加速期間 `hunger < 50` 或 `hydration < 50`，退回 `CRITICAL` 暫停回血但完整保留 `recoveryBoostAccumulatedHours` 已累計時數；當 `recoveryBoostAccumulatedHours >= 2.0`（2 小時額度用滿）時，立即轉為 `NATURAL_RECOVERY`（即使此時 `health < 40` 或尚未滿足 60/60/70，也不退回 `CRITICAL` 且不重置已累計時數）。
   4. **`NATURAL_RECOVERY` 分級回血與暫停 (`RecoveryMultiplier`)：** 處於 `NATURAL_RECOVERY` 下，當滿足 `hunger >= 60 && hydration >= 60` 時，依據當下 Mood 區間分級回血（按 `actualHours` 計算）：(1) `Mood >= 70`（心情良好）：每小時恢復 `+2.5 health`；(2) `Mood 40 ~ 69`（普通／略低落）：每小時恢復 `+1.25 health`（陪伴不足仍可緩慢康復）；(3) `Mood < 40`（明顯／嚴重低落）：暫停 `NATURAL_RECOVERY` 回血，需先透過撫摸、玩耍或零食安撫情緒。未滿足 `hunger >= 60 && hydration >= 60` 則亦暫停回血（維持 `NATURAL_RECOVERY` 狀態，唯有恢復至 `NORMAL` 後未來再度跌破 `40`，才視為全新救援週期重新獲得 `2.0` 小時 Boost 額度）。
   5. **全域滿血重置規則 (Global Full Health Reset)：** 無論處於 `CRITICAL`、`RECOVERY_BOOST` 或 `NATURAL_RECOVERY` 任一階段，當 `health >= 100` 時，`health` 立即 Clamp 為 `100`，`recoveryState` 轉為 `NORMAL` 且 `recoveryBoostAccumulatedHours = 0`。若同一時間點同時發生 `health < 40` 與 `hunger < 20`，依序先結算需求與 `health` 扣減，再觸發狀態機轉為 `CRITICAL`（僅在由 `NORMAL` 轉入 `CRITICAL` 的瞬間歸零累計時數）。
   6. **Care Pause 啟用前結算與凍結規則：** 啟用 Care Pause 前，必須先呼叫 `TimeEngine.advanceTo(pauseStartTimestamp)` 完成此前所有應有的離線模擬結算，再將 `isCarePaused` 設為 `true` 完全凍結 `TimeEngine` 衰退與 `RecoveryState` 累計時數；解除暫停時不補算暫停期間，直接將 `lastSimulatedAt` 更新為 `resumeTimestamp` 並執行一次狀態機檢查。

### 8.C.2 商品目錄與遊戲效果平衡表 (`food-catalog.v1.json`)

所有商品依「品類基準 + 個性化微調」配置效果，品牌合作商品享有完全相同的平衡公式。

**【三區塊商業化商品 Schema 規範（支援內部批次匯入與未來品牌商第三方 API）】**  
為兼顧品牌商自助維護商品資料與遊戲平衡絕對安全，每筆商品項目必須區分為三大責任區塊，搭配軟下架狀態 `status`：

1. **`externalSource`（外部同步識別，支援冪等更新）：**
   - `partnerId: string | null`（合作品牌商識別碼，一般／免費商品為 `null`）。
   - `externalSkuId: string | null`（廠商端唯一商品貨號，供 API／CSV 重複匯入時比對更新，避免重複建立）。
   - `feedSourceType: "manual" | "partner_api" | "partner_csv"`。
   - `syncedAt: string | null`（ISO-8601 時間戳，最後同步匯入時間）。
2. **`vendorInfo`（廠商透過 API／CSV 可維護之商品資訊，須經格式與內容審核）：**
   - `name: string`、`productType: "regular" | "sponsored" | "free"`、`dataType: "real" | "mock"`（UI 層對 `mock` 商品強制顯示「測試商品／模擬資料」標籤）。
   - `imageUrl: string | null`、`purchaseUrl: string | null`（導購連結）、`promoCode: string | null`（專屬折扣碼）。
   - `nutrition`（粗蛋白、粗脂肪、水分等分析）與 `ingredients: string`。
   - `sourceName: string`（必填：模擬商品標示 `"MVP 模擬測試資料"`；真實商品標示官方來源）。
   - `sourceUrl: string | null`（`mock` 可為 `null`；`real` 必填有效來源 URL）。
   - `dataVerifiedAt: string | null`（官方資料核實日期 `YYYY-MM-DD`；`mock` 為 `null`）。
   - `lastReviewedAt: string | null`（內部審查日期 `YYYY-MM-DD`）。
   - `disclaimer: string | null`（選填免責聲明，如 `"實際成分以原廠包裝標示為準"`）。
3. **`gameBalance`（僅拾暖官方可設定／由級距白名單自動約束，廠商 API 無權覆寫）：**
   - `category: "water" | "kibble" | "wet_food" | "treat"`、`price: number`（免費品為 `0`）、`gameEffect: { hunger: number; hydration: number; mood: number }`。
   - `status: "active" | "pending_review" | "discontinued"`：
     - `active`：商店上架販售且可使用。
     - `pending_review`：外部匯入新品待核對級距與內容，商店不顯示。
     - `discontinued`：軟下架狀態——商店隱藏不再販售，但**玩家背包內既有庫存仍可正常餵食不報錯**。
   - **免費基礎品規則：** `productType === "free"` 時為無限供應，直接透過 `FeedPet`／`DrinkWater` 使用，**不須購買亦不扣減 `inventory` 庫存**。

**【商品定價級距與固定效果白名單驗證準則】**  
MVP 階段不設自動營養換算公式，所有上架商品（含一般商品與品牌合作商品）均須由 PO 核准並登錄於固定商品效果白名單 `food-catalog.v1.json`。同一級距內允許依真實營養特性微調數值，但**定價級距上下限為硬性天花板（定價級距優先於營養微調，嚴禁跨級突破）**，且嚴禁以品牌合作身分、贊助金額或曝光合約作為任何加成參數。QA 驗證時逐筆核對商品之 `category`、`price` 所屬級距及 `gameEffect` 是否完全落於下表合法區間：

| 商品類別 | 定價級距（積分） | 合法飽食區間 | 合法水分區間 | 合法心情區間 |
| :---- | :---- | :---- | :---- | :---- |
| 飲水 (`water`) | 免費基礎 (`0`) | `+0` | `+32` | `+2` |
| 乾糧 (`kibble`) | 免費基礎 (`0`) | `+25` | `-2` | `+2` |
| 乾糧 (`kibble`) | 付費進階 (`80~110`) | `+26~+28` | `-2~-1` | `+5~+6` |
| 主食罐 (`wet_food`) | 入門級 (`50~70`) | `+25` | `+20~+21` | `+5~+6` |
| 主食罐 (`wet_food`) | 標準級 (`71~95`) | `+25~+27` | `+20~+22` | `+7~+8` |
| 主食罐 (`wet_food`) | 頂級 (`96~120`) | `+27~+28` | `+20~+22` | `+8~+9` |
| 零食 (`treat`) | 標準級 (`40~60`) | `+8` | `-1` | `+14` |

**Phase A 預設商品清單（8 項）：**

| 商品 ID (`itemId`) | 商品名稱 | 類別 | 合作類型 (`productType`) | 資料真實性 (`dataType`) | 定價 (積分) | 真實營養與成分標示 (`nutrition` & `ingredients`) | 遊戲效果 (`gameEffect`) |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| `free_basic_kibble` | 基礎日常乾糧 | 乾糧 | `free` (免費基礎) | `mock` | 0 (無限) | 粗蛋白 28% / 粗脂肪 12% / 水分 10%｜穀物、家禽副產品粉、維生素 | 飽食 `+25`、水分 `-2`、心情 `+2` |
| `free_fresh_water` | 過濾飲用水 | 飲水 | `free` (免費基礎) | `mock` | 0 (無限) | 純淨過濾水 100%（建議每日更換維持新鮮） | 飽食 `+0`、水分 `+32`、心情 `+2` |
| `shop_chicken_can` | 鮮燉嫩雞主食罐 | 主食罐 | `regular` (一般商品) | `mock` | 60 | 粗蛋白 12.5% / 粗脂肪 4.5% / 水分 78%｜去骨雞胸肉、雞高湯、牛磺酸 | 飽食 `+25`、水分 `+20`、心情 `+5` |
| `shop_salmon_mousse` | 野生鮭魚慕斯罐 | 主食罐 | `regular` (一般商品) | `mock` | 80 | 粗蛋白 11.8% / 粗脂肪 5.2% / 水分 80%｜野生鮭魚、魚油、洋車前子膳食纖維 | 飽食 `+25`、水分 `+22`、心情 `+8` |
| `brand_nu4pet_kitten` | 【陪心】屁孩罐－葡聚醣雞肉 | 主食罐 | `sponsored` (品牌合作) | `mock` | 90 | 粗蛋白 13.0% / 粗脂肪 5.0% / 水分 79%｜台灣鮮雞肉、β-葡聚醣、魚油、維生素 E | 飽食 `+26`、水分 `+21`、心情 `+8` |
| `brand_ziwi_venison` | 【Ziwi 巔峰】紐西蘭鹿肉主食罐 | 主食罐 | `sponsored` (品牌合作) | `mock` | 110 | 粗蛋白 12.0% / 粗脂肪 6.5% / 水分 78%｜紐西蘭放牧鹿肉、鹿肝、綠唇貝、海帶 | 飽食 `+28`、水分 `+20`、心情 `+9` |
| `brand_rc_hairball` | 【皇家】IH34 化毛配方乾糧 | 乾糧 | `sponsored` (品牌合作) | `mock` | 95 | 粗蛋白 34% / 粗脂肪 15% / 水分 8%｜脫水禽肉蛋白、洋車前子殼、甜菜漿 | 飽食 `+28`、水分 `-1`、心情 `+6` |
| `shop_freeze_dried` | 凍乾原肉丁零食 | 零食 | `regular` (一般商品) | `mock` | 50 | 粗蛋白 82% / 粗脂肪 8% / 水分 5%｜100% 冷凍乾燥雞胸肉丁 | 飽食 `+8`、水分 `-1`、心情 `+14` |

**熱量（v2.1.42）：** 商品的熱量由上表營養成分依 §8.C.6 同一公式計算，只用於體型，不改變任何回復效果或價格。

### 8.C.3 日常積分與「商品探索任務」平衡表 (`EconomyEngine`)

開局預設 **200 積分**。`dailyLimits` 隨 `GameState` 一起保存，包含裝置本地日期 `YYYY-MM-DD`、`lastClaimedTimestamp` 與當日已發放獎勵事件 ID 集合（`claimedRewardIds: string[]`）；每日獎勵採「每個裝置本地日曆日最多領取一次 ＋ 20 小時最小實際冷卻間隔」雙重規則，防止短時間內透過調整時區重複領取，同時保留正常早晚作息彈性：玩家領取每日簽到獎勵時，必須同時滿足：(1) `currentLocalDate > lastClaimedLocalDate`（防止時鐘回撥或往西跨時區日期倒退重複領取）；且 (2) `now - lastClaimedTimestamp >= 20 * 3_600_000`。若偵測時鐘回撥 (`now < lastClaimedTimestamp`) 或因跨時區旅行／手動調整致本地日期倒退 (`currentLocalDate < lastClaimedLocalDate`)，拒絕重複發放獎勵。不補發未登入日之簽到或互動積分。

1. **每日首次陪伴簽到 (`ClaimDailyCheckIn`)：** `+40` 積分（每日上限 1 次）。
2. **商品探索任務（不限品牌或一般商品，無廣告式領獎彈窗）：**
   - 每日首次開啟商店瀏覽 (`OpenShop`)：`+5` 積分。
   - 點開任一商品詳情頁並完整檢視營養成分分析 (`InspectProduct`，停留 `>= 3` 秒)：每款不重複商品 `+10` 積分（同商品當日重複開關不給分，每日探索獎勵上限 **30 積分**）。
3. **有效摸頭與玩耍互動 (`PetCat` / `PlayWithPet`)：** 每次有效互動 `+5` 積分與 `mood +3`（每日積分上限 **`25` 積分**，即前 5 次給積分；**超過每日 25 積分上限後，第 6 次起停止發放 `+5` 積分，但 `mood +3` 照常生效**，以確保緊急救援與正常陪伴不受積分上限阻斷）。
4. **跨日結算與高健康度日結獎勵：** 當執行 `advanceTo(now)` 偵測到 `currentLocalDate > lastActiveLocalDate`（本地日曆跨日）時，`ageInDays` 依實際經過的本地日曆天數遞增；高健康度日結獎勵（`+25` 積分）僅於**當次跨日結算完成後當下**判定一次：若 `health >= 90 && mood >= 80` 即發放 `+25` 積分，不補發離線期間錯過的舊日獎勵。
5. **連續照顧獎勵（v2.1.35 新增）：** 每連續照顧滿 `3` 天給 `+60` 積分，不佔第 3 點的每日 25 積分上限。
   - **照顧一天：** 同一本地日期內，給食物（`FeedPet` 或食物碗的 `FillBowl`）、給水（`DrinkWater` 或水碗的 `FillBowl`）、有效摸頭或玩耍（`PetCat`／`PlayWithPet`）各至少 `1` 次，順序不拘；三項湊齊的當下算完成。同商品已滿且新鮮度 `>= 30`，因而不生效的 `FillBowl`（包括背包庫存為 `0` 時），仍視為當天已給；碗內同商品已不新鮮（新鮮度 `< 30`）且背包庫存為 `0` 時，屬庫存不足而被拒絕，不算當天已給；其他被拒絕的指令、冷卻中無效的互動、貓自己吃喝與簽到都不算。
   - **計數與發放：** 完成時，若 `bridgedDate` 不為 `null` 且當天不晚於 `bridgedDate` 的次一日，天數 `+1`；否則天數設為 `1`。接著將 `completedDate` 設為當天，`bridgedDate` 設為兩者中較晚的日期。達 `3` 天立即發放並將天數歸 `0`，次日完成即為 `1`，因此第 3、6、9 天各給一次。
   - **中斷：** 只影響天數，不扣積分，也不影響健康與心情。
   - **Care Pause：** 暫停期間的指令不計入照顧；因暫停而未完成照顧的日期（含開始與解除當日）不增加天數，也不算中斷。開始與解除當日在未暫停的時段完成照顧，照常計算。
     - 啟用當下：若 `bridgedDate` 不為 `null` 且當天不晚於其次一日，`bridgedDate` 推進為兩者中較晚的日期；否則表示已中斷，天數歸 `0`、`bridgedDate` 設為 `null`。
     - 解除當下：`bridgedDate` 不為 `null` 時，推進為 `bridgedDate` 與解除當日中較晚的日期；為 `null` 時不變。
     - 兩個時點都用當下的裝置本地日期，不事後回推。
   - **防重複：** 指令只有在未暫停、當天晚於 `completedDate`（或其為 `null`）、當天不早於 `today` 的日期，且指令時間不早於 `lastSimulatedAt` 與 `lastRewardAt` 時才計入；不符者完全不更動 `careStreak`，因此同一本地日期最多完成 `1` 次。兩次發放至少相隔實際 `48` 小時，不足時該次不發放，天數照常歸 `0`。
   - **保存：** `dailyLimits.careStreak`（選填，預設 `{ days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null }`），跨日不清除。`bridgedDate` 為完成照顧或因 Care Pause 而視為未中斷的最後日期；`today` 型別為 `{ localDate: "YYYY-MM-DD"; fed: boolean; watered: boolean; interacted: boolean } | null`，`completedDate`、`bridgedDate` 為 `"YYYY-MM-DD" | null`，`lastRewardAt` 為 Unix 時間戳 (ms) 或 `null`；有指令計入且當天晚於其日期時，才改為當天並重新記錄。`lastRewardAt` 只在實際發放時更新。

### 8.C.4 貓碗、新鮮度與自己吃喝（v2.1.35 新增）

1. **容量與放入 (`FillBowl { bowl, itemId }`)：**
   - 食物碗最多 `3` 份，只收 `kibble`、`wet_food`、`treat`；水碗最多 `4` 份，只收 `water`；一個碗一次只放一種商品。類別不符或背包庫存不足時不生效；依下表屬同商品、新鮮度 `>= 30` 且已滿而不生效者（包括 `discontinued` 商品），先於庫存判定。`discontinued` 商品依 §8.C.2，背包仍有庫存者可放入。
   - 依碗的現況，由上而下採用第一個符合的情形：

| 碗的現況 | 免費乾糧／飲水 | 背包食物（放 `1` 份、扣 `1` 份庫存；除「已滿」一列外，庫存為 `0` 時一律拒絕、碗內不變） |
| :---- | :---- | :---- |
| 空碗 | 補到全滿 | 放入 1 份 |
| 不同商品 | 倒掉舊的，補到全滿 | 倒掉舊的，放入 1 份（碗已滿也可） |
| 同商品，新鮮度 `< 30` | 全部換新並補滿 | 倒掉舊的，放入 1 份 |
| 同商品，新鮮度 `>= 30`，已滿 | 新鮮度 `>= 70` 不生效；`< 70` 全部換新 | 不生效、不扣庫存（庫存為 `0` 時亦同） |
| 同商品，新鮮度 `>= 30`，未滿 | 全部換新並補滿 | 加入 1 份，`placedAt` 取新舊份數的加權平均 |

   - **倒掉 (`EmptyBowl { bowl }`)：** 玩家可隨時把碗清空，碗設為 `null`；空碗時不生效。不加心情、不計照顧紀錄、不給積分，也不喚醒貓。
   - 倒掉的食物不退回庫存。不論是換食物或按「倒掉」，倒掉的是新鮮度 `>= 30` 的背包食物時，介面須先確認。不生效的 `FillBowl` 不計照顧紀錄。
2. **新鮮度：** `freshness = min(100, 100 * max(0, 1 - (bowlNow - placedAt) / (freshHours * 3_600_000)))`，不分日夜。`bowlNow` 平時為目前模擬時間；Care Pause 期間固定為暫停起點（即凍結中的 `lastSimulatedAt`）。放入時 `placedAt = bowlNow`，加權平均亦以此計算。

| 類別 | `freshHours` |
| :---- | :---- |
| 乾糧 (`kibble`) | `30` |
| 主食罐 (`wet_food`) | `8` |
| 零食 (`treat`) | `30` |
| 飲水 (`water`) | `30` |

3. **開始與停止：** 食慾對應 `hunger` 與食物碗，愛喝水對應 `hydration` 與水碗。數值 `<=` 開始門檻時，一次吃 `1` 份，重複至 `>=` 停止門檻、碗空或不新鮮為止。

| 食性 | 開始門檻 | 停止門檻 |
| :---- | :---- | :---- |
| `low` | `60` | `80` |
| `normal` | `70` | `85` |
| `high` | `75` | `95` |

   - **生病（`recoveryState !== "NORMAL"` 或 `health <= 40`）：** 貓變得不愛吃喝，一律採用 `low` 的門檻；`FillBowl` 生效時因主人陪著，會連續吃到對應數值 `>= 80`、碗空或不新鮮為止。納入 `health <= 40` 是為了在抵達 `40` 的精確交點就切換，使結果與分段方式無關。
   - **放入當下（未生病，v2.1.42 修訂）：** `FillBowl` 生效後，對應數值 `<=` 該貓開始門檻才吃喝，並依本點一般規則吃到停止門檻、碗空或不新鮮為止；高於開始門檻時不吃。
   - **睡眠中：** 睡著時需求照常依夜間係數下降；數值 `<=` 開始門檻時貓會自己醒來吃喝，吃完再睡。睡眠中 `FillBowl` 生效且依上列放入當下的規則會吃喝時，貓同樣會醒來吃（比照 §8.B.1 Priority 80 的夜間可喚醒規則）。份數與數值的結算不分睡醒、不分日夜。
   - `GameCommand`、`recoveryState` 改變或 Care Pause 解除後，若數值已 `<=` 當下的開始門檻，立即判定。
   - 同一時間點先結算食物碗、再結算水碗；吃食物使 `hydration` 降到開始門檻時，同一時間點接著喝水。
4. **每份效果：**
   - `freshness >= 70`：飽食與水分採商品完整效果。
   - `30 <= freshness < 70`：飽食與水分的**正向**效果乘以 `0.5 + (freshness - 30) / 80`；負向效果照原值。
   - `freshness < 30`：不吃、不扣份數、無任何效果。
   - 心情增加 `(商品 mood 效果 + 2) * freshness / 100`，保留小數；免費乾糧與飲水全新時為 `+4`。加值 `2` 對所有商品相同，不得因品牌而異。
   - 所有需求結算後 Clamp 於 `0~100`。新鮮度不直接改變健康。
5. **照顧紀錄與積分：** 每次生效的 `FillBowl` 不論份數，計 `1` 次照顧紀錄：食物比照以該商品執行 1 次 `FeedPet`，水比照 1 次 `DrinkWater`，更新 §8.A.1 `memories` 的對應欄位。放入動作本身不加心情。貓自己吃喝不計玩家互動、不影響個性養成、不給積分。連續照顧獎勵見 §8.C.3 第 5 點。
6. **Care Pause：** 期間不吃喝（包含 `FillBowl` 放入當下的吃喝），新鮮度停止下降。解除時，兩碗的 `placedAt` 都加上暫停時長（解除時間減暫停起點）；暫停期間放入者因此自解除時起算。順延完成後才依第 3 點判定，不補做放入當下的吃喝。
7. **直接餵食：** `FeedPet`／`DrinkWater` 保留原有效果，不經過貓碗，也不套用新鮮度。
8. **傲嬌：** 貓自己吃免費乾糧時，沿用 §8.B.2 第 1 點的先嫌棄再吃，只影響動畫。

### 8.C.5 貓砂盆、如廁與清理（v2.1.41 新增）

下列比較皆沿用 §8.C.1 的 `VALUE_EPSILON` 容差，時間一律由注入的 `Clock` 提供。本功能的狀態為 `PetState.litterBox`（§8.A.1）。

1. **攝取累計：** 貓每次吃喝（貓碗自己吃喝、`FillBowl` 當下吃喝、`FeedPet`、`DrinkWater`），取**實際增加量**（套用上限 `100` 之後的增加值，只取正值）：`hydration` 增加量加入 `bladder`；`hunger` 增加量加入 `bowel`。主食罐補的水分同樣計入 `bladder`。需求的自然衰退不影響累計。
2. **產生：** `bladder >= 30` 時扣 `30`，排入一筆 `{ kind: "pee", dueAt: 該次吃喝時間 + 2 小時 }`，重複到小於 `30`；`bowel >= 75` 時扣 `75`，排入 `{ kind: "poop", dueAt: 該次吃喝時間 + 8 小時 }`，重複到小於 `75`。累計不得為負。`pending` 最多 `64` 筆，已滿時照扣累計但不再排入（同一次吃喝先排 `pee`）。暫停中的吃喝自解除暫停起算。
3. **上廁所：** 模擬時間到達 `dueAt`（含相等）時移入貓砂盆：對應次數 `+1`（上限 `99`），發出 `LitterBoxUsed { kind }`，事件時間為 `dueAt`。依 `dueAt` 由小到大處理，同時間先 `pee` 後 `poop`。盆由乾淨變髒時 `dirtySince = dueAt`。
4. **不影響其他數值：** 不改變飽食、水分、心情、健康、積分、Recovery、照顧天數、家門與睡眠；不計玩家互動、不喚醒貓。
5. **清理（`CleanLitterBox`）：** `pee`、`poop` 歸 `0`、`dirtySince = null`，發出 `LitterBoxCleaned { pee, poop }`（帶清理前的次數）；不影響 `bladder`、`bowel` 與 `pending`。盆已乾淨時不生效，拒絕原因 `LITTER_BOX_ALREADY_CLEAN`。不給積分、不加心情、不計連續照顧、不喚醒貓。
6. **太久沒清（`overdue`）：** `dirtySince` 不為 `null` 且現在 − `dirtySince` `>= 24` 小時。只影響提示與貓的小動作（§8.D），沒有健康、心情或積分懲罰。
7. **Care Pause：** 暫停期間凍結；解除時 `pending[].dueAt` 與 `dirtySince` 同步往後延暫停時間（比照 §8.C.4 貓碗 `placedAt`）。暫停中可以清理。
8. **分段不變性：** 一次推進與任意分段推進的結果必須相同。
9. **存檔：** `PetState.litterBox` 為選填，缺少時視為 `{ pee: 0, poop: 0, dirtySince: null, bladder: 0, bowel: 0, pending: [] }`；`schema_version` 維持 `2`。存在時須驗證：數值有限且非負、次數為 `0～99` 整數、`bladder < 30`、`bowel < 75`、`pending` 長度不超過 `64`、`kind` 合法；盆乾淨（`pee` 與 `poop` 皆為 `0`）與 `dirtySince` 為 `null` 必須一致。新領養的貓從預設值開始。
10. **隨機：** 本功能不使用隨機數，不得改變既有隨機數的消耗順序。

---

### 8.C.6 體型（v2.1.42 新增）

下列比較皆沿用 §8.C.1 的 `VALUE_EPSILON` 容差，時間一律由注入的 `Clock` 提供。狀態為 `PetState.body`（§8.A.1）。

1. **熱量：** 每 `100 g` 大卡 `= 蛋白質% × 3.5 + 脂肪% × 8.5 + 碳水% × 3.5`；`碳水% = max(0, 100 − 蛋白質% − 脂肪% − 水分% − 其他%)`，其他%：乾糧 `10`、主食罐 `3`、零食 `5`。一份克數：乾糧 `20`、主食罐 `80`、零食 `3`；飲水 `0` 大卡。所有商品使用同一算法，不得因品牌而異。
2. **體質：** 以 `${seed}:physique:v1` 初始化獨立的 `mulberry32-v1`，抽 1 次 `r`，`r < 0.25` 為易胖。不寫入存檔，不得消耗其他亂數序列。
3. **吃：** `fatKcal += 一份大卡 × 比例 × 食量係數 × 8`。食量係數：`appetite` 為 `high` 時 `1.1`，其餘 `1.0`。自己吃與 `FillBowl` 當下吃喝的比例 = 實際增加的飽食 ÷ 該商品標示的飽食效果；`FeedPet` 比例固定為 `1`（吃飽了還餵也算熱量）。
4. **消耗：** 每小時 `fatKcal −= 標準日需 × 體質係數 ÷ 24 × 8`。`標準日需 = 73.6 ÷ 25 × 免費乾糧一份大卡`；體質係數：易胖 `0.88`，其餘 `1.0`。
5. **陪玩：** 每次生效的 `PlayWithPet` 扣 `標準日需 × 0.03 × 8`，每個本地日期最多 `5` 次。
6. **範圍與等級：** `fatKcal` 限制在 `0～15000`。升級：`>= 6000` 為 `level 1`、`>= 12000` 為 `level 2`；降級：低於 `4500` 回 `0`、低於 `10500` 回 `1`。等級改變時發出 `BodyLevelChanged`。一次跨到 `level 2` 時發出一個事件（`0` 到 `2`），並視為已到 `level 1`。
7. **不影響其他：** 不改變飽食、水分、心情、健康、Recovery、積分、出門與作息。體型等級只改變畫面呈現，不改寫 `PetAppearance`。
8. **Care Pause：** 期間凍結；期間的吃喝與陪玩不計入體型。
9. **分段不變性：** 一次推進與任意分段推進的結果必須相同。
10. **存檔：** `PetState.body` 為選填，缺失視為 `{ fatKcal: 0, level: 0, playDate: null, playCount: 0 }`；`schema_version` 維持 `2`。

---

## 8.D UI/UX 介面與操作動線 (UI/UX Flow)

1. **開局領養流程（MVP 預設帳號總免費擁有 1 隻，架構預留多養槽位）：**
   - 父母挑選目標採「爸爸／媽媽候選貓房」（先選品種進入該品種貓房，父母清單中的貓各自在房內互動，點選貓咪或底部頭像挑選，一間房放不下時分成多間房左右切換）➔ 「確認配對」卡片頁 ➔ 誕生一胎 **3～5 隻**同胎小貓進入「產房」（爸媽與同胎小貓在房內互動，點小貓後顯示資訊卡與「領養這隻」；第一版垂直切片先採卡片版，候選貓房與產房於第一版驗收後接續實作，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) U-2／U-4／U-6；仍依 R1 每日免費上限 3 胎，垂直切片並具跨重啟本機持久化與 Android 單調時鐘防調快保護，詳見 [ADR-007](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md)；放棄本胎重抽前提示「此胎貓咪將由其他玩家領養」，用完 3 胎保留最後一胎可領養）➔ 檢視同胎各貓外觀、性別、遺傳小知識、隱藏小怪癖提示（僅示有／無，不示數量與名稱）與罕見公三花彩蛋祝賀 ➔ 挑選有眼緣之小貓領養命名（1～12 字元；命名時顯示這隻小貓的個性，不提示其餘兄弟姊妹的去向（v2.1.40）；v2.1.42 起個性只顯示最高的 1 項，其餘為「？？？」（§3.3），確定領養後鎖定外觀、`seed` 與 `fatherPetId`/`motherPetId`）➔ 平台權限引導（Android 引導懸浮窗授權；iOS 桌面 Widget 教學待未來 iOS 階段一併實作，依 `ADR-006` S2 排最後）。僅 Android：領養完成第一次進主房間時，顯示一次提示「打開家門後，牠偶爾會自己跑到你的手機桌面找你。」，按鈕為「打開家門」「先不要」。v2.1.42 起此提示排在新手引導（§8.D.2）之後。「打開家門」等同切換為沒上鎖（未授權懸浮窗時先引導授權，拒絕則維持上鎖）。家門預設仍為上鎖；提示顯示時 App 被關閉不補顯示，已領養的舊貓不顯示（v2.1.39）。
2. **主房間與控制選項 (`HomeScreen`)：**
   - 頂部顯示四大狀態條與積分；底部為「背包餵食」、「商店」、「圖鑑」與「設定」。
   - **貓碗（v2.1.35 新增）：** 房間內顯示食物碗與水碗，並排放在盆栽旁、靠牆處。剩餘份數等於容量為「滿」、`0` 為「空」，其餘為「一半」。碗內飼料與水在新鮮度 `>= 50` 為原色、`< 50` 微灰、`< 30` 灰黑，碗本身不變色（變色圖由程式產生；v2.1.42 取代原本以 `70`／`30` 分三段的呈現，§8.C.4 的 `70`／`30` 效果門檻不變）。食物碗新鮮度 `< 50` 時上方顯示 `3` 條直立波浪線，往上飄並淡出，`< 30` 顏色加深，減少動態時靜止；水碗不顯示波浪線。碗空了或新鮮度 `< 30` 時，食物碗與水碗上方都顯示同一個驚嘆號（選單開著時先收起）；食物碗的驚嘆號與波浪線不得重疊；換新後同時消失。點碗開啟只有圖示的選單：「補滿」與「倒掉換新」（空碗時只有「補滿」），不寫字，名稱與新鮮度只給螢幕報讀。「倒掉換新」依序執行 `EmptyBowl` 與免費乾糧或飲水的 `FillBowl`，不留空碗；§8.C.4 需先確認的情況仍以文字確認。已揭露的食性與其他特徵（§3.2、§3.3）顯示在展開的狀態面板。微灰與波浪線依 `dull`，灰黑與驚嘆號依 `spoiled`（§8.C.3 ViewModel），平台不自行計算新鮮度。
   - **家門（v2.1.37 新增，僅 Android）：** 主房間提供「上鎖／沒上鎖」切換，並說明上鎖時貓不會自己出門、但仍能回家吃喝。切換為沒上鎖需要懸浮窗權限；未授權時引導授權，玩家拒絕則維持上鎖。
   - **貓砂盆（v2.1.41 新增）：** 房間內顯示貓砂盆，畫在貓後面，依內容顯示乾淨、有尿尿、有便便、兩者都有四種圖；點擊範圍不得與食物碗、貓門重疊（位置見 `docs/architecture/HOME-SCENE-LAYERS.md`）。有尿尿或便便時盆上方顯示驚嘆號。點貓砂盆時，符號收起，原位置只出現一顆「清理」按鈕：以貓砂鏟圖示表示，不寫字，「清理」只給螢幕報讀，乾淨時也一樣。按下立即執行 `CleanLitterBox`；貓砂鏟先左右擺動，擺完才顯示乾淨的圖，減少動態時不擺動、立即顯示。乾淨時按下只提示「貓砂盆很乾淨」。無障礙名稱與減少動態設定比照貓碗。
     - 前景收到 `LitterBoxUsed`：貓走到盆的位置，以現有坐姿停約 `4` 秒再走回原位。貓正在睡覺、被互動、吃喝、玩耍、外出或已有其他動作時不演出，只換圖，不排隊補演；回到前景時補算出的事件也不演出。
     - `overdue`：驚嘆號換成生氣符號，貓閒置時偶爾走到盆邊坐一下，不影響其他互動；減少動態時不走過去，上廁所照算（v2.1.45）。
   - **玩具（v2.1.41 新增，v2.1.42 修訂）：** 玩家點房間的毛線球或從工具列選玩具時，毛線球一定滾（減少動態時照既有規則；「一定滾」只指毛線球），貓不一定回應。下列三種情境的機率適用所有玩具。下列亂數各以獨立的 `mulberry32-v1` 抽 1 次 `r`，`r < p` 成立；不得消耗其他亂數序列。在家醒著與貓在外面兩式的 `moodAdj` 相同：`mood >= 70` 為 `+0.15`、`40 <= mood < 70` 為 `0`、`mood < 40` 為 `−0.15`。
     - **在家醒著：** `p = clamp(0.55 + 0.003 × (curiosity − laziness) + moodAdj, 0.20, 1.00)`，種子 `${seed}:toy:v1:${now}`。
     - 過來玩：玩毛線球時，貓若正閒著，先走到球旁，在坐墊、窗台或跳台上時先跳下來；其餘情況與減少動態時在原地玩。開始玩時才執行 `PlayWithPet`，玩耍期間首頁顯示 ❤️（取代 🎾）。走過去途中被其他互動、拖曳、睡覺或離開首頁中止時，不玩也不補玩。
     - 不過來：玩具自己動一次，貓不受影響；不執行 `PlayWithPet`，不改心情、積分與照顧紀錄，可立即再試。
     - **貓在外面（放養中）：** `p = clamp(0.35 + 0.006 × (curiosity − laziness) + moodAdj, 0.10, 0.95)`，種子 `${seed}:toy-away:v1:${now}`。成立則貓回家玩並套用 `PlayWithPet`；不成立顯示「牠在外面玩，沒理你」。答應等同叫牠回家：結束桌面顯示，發出原因為 `toy` 的 `PetReturnedHome`，記入貓咪日記，不發通知；玩完後依 §8.B.4 第 6 點停留，之後可再出門。放養中工具列的玩具可用。因玩具回家不佔用、也不改變任何出門時段。貓在外面播放 §8.B.1 Priority 90 生氣動作的 `4` 秒內丟玩具時，必定不回家：貓留在外面，叫一聲生氣（音效關閉時不叫），同樣顯示「牠在外面玩，沒理你」；生氣結束後照原規則（v2.1.44）。
     - **貓在睡覺：** `p = clamp(0.15 + 0.005 × (curiosity − laziness), 0.03, 0.40)`，本地 `23:00～07:00` 再 `× 0.5`，種子 `${seed}:toy-sleep:v1:${now}`。成立則醒來玩（套用 `PlayWithPet`），玩完回去睡。生病時 `p = 0`。
     - **打擾：** 睡覺時不成立計 1 次打擾；`10` 秒內滿 `4` 次，貓醒來生氣，心情 `−3` 但不低於 `40`（原本 `<= 40` 不扣），由 `PlayToy` 指令在 Game Core 判定並扣心情，不另設指令，發出 `SleepDisturbed`，計數歸零；打擾計數放執行期記憶體；摸摸與戳貓不計入打擾；同一段睡眠內睡覺玩球 `p = 0`，之後每滿 `4` 次再套用一次。「同一段睡眠」指：生氣時本地時間在 `23:00～07:00` 者，至下一個 `07:00` 前；其他時段者，生氣後 `2` 小時內。此狀態只放執行期記憶體，不寫入存檔，重開 App 即重算。生氣沿用既有被惹生氣的動畫、優先級與時長（§8.B.1 Priority 90），結束後回去睡。生病時只滾球，不計打擾、不扣心情。
     - 以上不改變健康與積分的既有公式。
   - **窗外日夜（v2.1.42 新增）：** 房間背景依當地日出日落顯示，日出（含）～日落（不含）為白天，其餘為晚上；跨過日出、日落與換日時自動更新，與貓睡醒無關。手機與網頁共用同一份判斷。窗外日夜只看時間；睡覺的剪影、呼吸與 💤 只看貓是否睡著，兩者互不影響。不改變貓的 `07:00`／`23:00` 作息。本版不含當地天氣（下雨、陰天）。
     - **計算方式：** 由裝置的 IANA 時區名稱查出該時區代表城市的經緯度，加上當地日期計算日出、日落。對照表取自 IANA 時區資料的 `zone.tab`（公有領域），舊名稱（alias）也要能查到。不要求任何權限、不連網、不新增套件。
     - **退回規則：** 取不到時區、查無對應，或時區與裝置目前的時差不符時，以 `06:00`（含）～`18:00`（不含）為白天。
     - **高緯度：** 永晝整天為白天，永夜整天為晚上。
     - **精度：** 與公開的日出日落時刻相差不超過 `5` 分鐘。
   - **啟動畫面（v2.1.42 新增）：** 啟動時不顯示「載入小貓中…」與轉圈（手機與網頁都適用）；網頁首頁啟動時也不顯示「正在為小貓上色…」與「正在載入 Rive 動畫…」。領養流程中的其他載入字樣不在此限。合成結果存在 App 快取目錄，下次重複使用；識別鍵涵蓋外觀輸入、素材內容與合成程式版本；缺漏或損壞時重新合成；最多保留目前這隻貓的一組。動畫就緒前顯示靜態圖，第一次沒有靜態圖時留空；任何時候不得同時出現兩隻貓；載入失敗仍顯示既有錯誤。
   - **領養時提前做圖（v2.1.42 新增）：** 選定要領養的小貓、進入命名畫面時，就在背景開始製作牠進貓家要用的圖；確認命名後，貓家直接沿用同一次製作的結果，不得重做。命名畫面的輸入與操作不得因此卡頓；返回上一步或改選別隻時取消並釋放，不留下檔案。製作失敗不影響命名與領養，進貓家時再照原流程重試。「愛你，喵定了！」畫面至少顯示 `2.5` 秒，貓準備好才進貓家，最久 `15` 秒。手機與網頁一致。
   - **狀態面板（v2.1.44）：** 上方狀態列展開時，點展開的面板以外任何地方即收合；那一下只負責收合，不會摸到貓或按到其他按鈕。點面板裡面不收合。貓咪日記視窗同樣點外面即關閉。
   - **照顧保護與顯示設定：** 支援「暫時隱藏懸浮窗至通知列」、「貓咪顯示尺寸調整（小／中／大）」以及「照護暫停保護模式 (Care Pause)」。
3. **商店與商品詳情頁 (`ShopScreen` & `ProductDetailModal`)：**（階段邊界：Phase B 僅建立固定 Mock Data 之靜態 UI Prototype，不含購買與經濟結算；正式商品目錄、積分購買、背包、探索任務與 Remote Config 統一於 Phase D 上線。）
   - 列表支援分類篩選與「品牌合作／測試商品」清晰標示；詳情頁完整呈現「真實品牌、原料、粗蛋白／脂肪／水分分析、資料來源、免責標示與更新日期」，以及獨立區塊的「遊戲回復數值」與「購買放入背包」按鈕。

### 8.D.1 貓咪日記（v2.1.42 新增）

1. **紀錄內容：** 出門（含玩家手動放養）、回家（含原因）、自己吃、自己喝、尿尿、便便、陪玩、被吵醒、特徵揭露、體型變化。以事件發生時間記錄，離線補算出的事件相同。同類事件在 `10` 分鐘內合併。
2. **保存：** 存在裝置的獨立鍵，不放入貓的存檔；預設保留 `3` 天，可改為 `7` 天，讀寫時刪除過期資料；換貓或重置時清空。資料損壞時視為空，不影響遊戲。
3. **入口：** 在狀態面板，依日期分組，新的在上。打開時只展開今天，更早的日期只顯示日期，點一下展開或收合（v2.1.44）。
4. **每天一行（v2.1.44）：** 打盹、自己玩毛線球、主動撒嬌不逐筆列出，合成當天最上面一行，例如「今天打盹 6 次、自己玩球 8 次、來找你撒嬌 12 次」；沒發生的項目不寫。次數為實際次數，不套用 `10` 分鐘合併，存在同一個日記獨立鍵；既有日記照常讀取。只看不玩不計。
5. **自己回家玩球（v2.1.44）：** 屬回家的一種原因，照第 1 點逐筆列出。不想理你、伸懶腰與理毛不記入日記。

### 8.D.2 放養引導與新手引導（v2.1.42 新增）

1. **第一次放養：** 放養圖示旁顯示小泡泡「讓牠去手機桌面玩」，點過後不再出現。按下圖示先顯示說明卡（「好」／「先不要」）；缺少權限時說明用途並帶往系統設定，玩家同意並回到遊戲後即出門。泡泡在新手引導結束後、且從未放養過時才出現。
2. **新手引導：** 依序介紹餵食、喝水、摸摸、玩球、貓砂鏟、放養、貓門；每一步都有「跳過」；第一次命名完成後自動出現一次，既有玩家不自動出現；可從齒輪重新叫出。§8.D 的首次「打開家門」提示排在引導之後。網頁沒有放養與貓門，引導略過這兩步。
3. **貓門用途：** 只寫在引導中，房間畫面不加文字。

---

## 8.E 存檔架構、遷移規範與自動化驗收劇本

### 8.E.1 雙階段存檔與時間戳單一權威規範 (Save Migration)

1. **時間戳單一權威來源：** `PetState.lastSimulatedAt` 為遊戲模擬時間的唯一權威來源；資料庫外層之 `created_at` 與 `updated_at` 僅供維運追蹤，寫入時由 Adapter 注入之 `Clock` 同步填入，不得與 `PetState.lastSimulatedAt` 產生雙頭馬車。
2. **Phase A (Windows 本機)：** 採用防損 JSON 寫檔流程（先寫入 `save.tmp` ➔ 驗證 JSON 結構 ➔ 備份舊檔為 `save.bak` ➔ 原子替換為 `save.json`）。
3. **Phase C (手機端 SQLite)：**
   - `game_saves` 表包含：`id`、`schema_version`（目前為 `2`；此 Schema 版本於 Master PRD v2.1.4 引入，v2.1.5 ～ v2.1.42 維持向後相容，v2.1.30、v2.1.35、v2.1.36、v2.1.37、v2.1.41 與 v2.1.42 新增欄位皆為可選或具預設值）、`game_core_version`、`pet_state_json`（完整序列化保存整個 `PetState`，明確包含 `microchipId`、`genetics`、`appearance`、`basePersonality`、`quirks`、`discoveredQuirks`、`memories`、`needs`、`health`、`recoveryState`、`recoveryBoostAccumulatedHours`、`lowMoodDuration`、`isCarePaused`、`coins`、`inventory`、`lastSimulatedAt`、`foodBowl`、`waterBowl`、`selfFeedingStats`、`homeDoor`、`litterBox`、`body`、`traitDays`）、`daily_limits_json`、`created_at`、`updated_at`。
   - `game_events` 表僅作為行為追蹤與除錯日誌（非主存檔來源），定期清理超過 30 天之舊紀錄。
4. **存檔升級遷移規則 (Migration)：** 每次 App 升級偵測到 `schema_version` 落後時，先自動備份原始存檔再執行漸進式遷移腳本（`v1 -> v2`），當載入 `schema_version = 1` 的舊存檔時，自動補齊 `microchipId: null`、`genetics.fatherPetId: null`、`genetics.motherPetId: null`、`recoveryBoostAccumulatedHours: 0`、`lowMoodDuration: { below40Hours: 0, below20Hours: 0 }` 與 `isCarePaused: false` 等預設值，**嚴禁因版本更新而重置或重新生成既有貓咪的外觀與個性**；若遷移失敗則安全回退至備份檔。

### 8.E.2 核心自動化驗收測試案例 (Vitest Acceptance Criteria)

RD 完成 Phase A 時必須通過以下 10 項核心測試與照護負擔驗證：

1. **TC-01（基因確定性與 Golden Test）：** 固定 `seed: "test-seed-001"`、`prngAlgorithmVersion: "mulberry32-v1"`（FNV-1a 32-bit 雜湊）、`geneticsVersion: "1.0.0"`，連續生成 10 次結果 100% 一致；對於不同 seed（`"test-seed-001"` vs `"test-seed-002"`），驗證 PRNG 抽取序列確實不同並比對正式鎖定之 Golden Fixture（`tests/fixtures/genetics-golden-v1.json`，於 `S1-3` 經 QA 與 Reviewer 逐步驟核對公式無誤後首次鎖定），不要求不同 Seed 必須產出不同外觀；另驗證新增或移除步驟 5 小怪癖抽取不影響步驟 1～4 外觀輸出。
2. **TC-02（特殊骨架雙親與跨品種統計分布）：** 使用獨立固定種子序列 `seed_0001 ~ seed_1000`（每次獨立初始化 PRNG 確保狀態隔離）：
   - `munchkin + maine_coon`：驗證 `body` 為 `short_legs` 佔 `50% ± 5%`、`giant_fluffy` 佔 `25% ± 5%`、`normal` 佔 `25% ± 5%`（互斥單值枚舉）。
   - `munchkin + munchkin`（雙親同種純種）：驗證 `body` 為 `short_legs` 佔 `90% ± 5%`、`normal` 佔 `10% ± 5%`。
   - `exotic + domestic`（單親加菲跨配）：驗證 `head` 為 `flat_face` 佔 `60% ± 5%`、`standard_round` 佔 `40% ± 5%`。
   - `exotic + exotic`（雙親同種純種）：驗證 `head` 為 `flat_face` 佔 `90% ± 5%`、`standard_round` 佔 `10% ± 5%`。
   - `domestic + ragdoll`（米克斯＋純種跨配，正反父母順序均測）：驗證一般未鎖定圖層（如 `eyes`、`body`）米克斯約 `30%`、布偶約 `50%`、變異約 `20%`（誤差 `± 5%`），且初始 `breedBase` 吻合 `round(domestic * 0.3 + ragdoll * 0.7)`。
   - `ragdoll + ragdoll`（雙親同種純種一般圖層）：驗證一般圖層繼承布偶預設特徵約 `90%`、變異路徑約 `10%`（誤差 `± 5%`）。
3. **TC-03（時間步進、日夜邊界切割與分段一致性）：** 測試 `22:50 ~ 23:05` 跨夜邊界自動拆分為 10 分鐘日間 (`1.0`) + 5 分鐘夜間 (`0.3`) 之精確結算驗證；`06:45 ~ 07:15` 跨日、未滿 15 分鐘零頭累計、24 小時一次補算與 4 次 × 6 小時分段補算結果誤差 `< 1e-9`，以及時鐘回撥後恢復正常時間的補算正確性。
4. **TC-04（健康救援狀態機完整邊界）：** 驗證 `health = 40` 不進 `CRITICAL`、`health = 39` 進入 `CRITICAL`（僅轉換時重置累計時數）；餵食補水達 50/50 進入 `RECOVERY_BOOST`（按 `actualHours` 計算）；中途飢餓跌至 49 暫停並保留已累計時數，重新餵食後繼續累計；當 `recoveryBoostAccumulatedHours >= 2.0` 用滿後，即使 `health = 30`（仍 `< 40`）且未達 60/60/70 亦正確轉為 `NATURAL_RECOVERY` 等待照護，絕不卡死或重置累計時數；單步跨越 40 與上限 100 Clamp 驗證。
5. **TC-05（行為仲裁、滑動窗口與冷卻邊界）：** 驗證 Priority `100 > 90 > 80 > 60 > 40 > 10`；同觸發 Priority 100 多項條件時 `iconIds` 合併且主動畫依固定序執行；`PokePet` 10 秒滑動窗口第 4 次觸發 Priority 90，`eat` 跨過 `23:00` 不被睡眠中斷。另須完整驗證 Priority 90 結束後 15 秒互動冷卻（冷卻期間再 Poke 不延長冷卻）：(1) 15 秒內 `PetCat` 可播放動畫但不增加 Mood / 積分；(2) 15 秒內 `PlayWithPet` 可播放動畫但不增加 Mood / 積分；(3) 冷卻結束後 `PetCat` 恢復正常獎勵；(4) 冷卻結束後 `PlayWithPet` 恢復正常獎勵；(5) 冷卻期間 `FeedPet` / `DrinkWater` 不受互動冷卻限制，照常生效。
6. **TC-06（傲嬌干預與記憶計算）：** `tsundere >= 70` 餵免費乾糧依機率觸發撇頭再吃；驗證最近 7 天互動佔 70% 與歷史 30% 的人格計算公式；驗證 MVP 4 款 `QuirkModifiers` 加法與乘法修正及 `[0.05, 0.95]` Clamp。
7. **TC-07（商品探索防重與跨日重置）：** 開局 200 積分，同商品同日重複開啟不給分、跨午夜（`23:59 ➔ 00:01`）正確重置上限、單日探索上限 30 積分、購買與背包使用扣減、免費品無限使用不扣背包、軟下架商品 (`discontinued`) 隱藏商店但背包可用及 100 上限 Clamp。
8. **TC-08（365 天長時穩定性模擬）：** 連續模擬 365 天隨機玩家行為（含 Care Pause 開關、長期未登入、只用免費糧水），驗證無 `NaN`、`Infinity` 或負數積分，且存檔序列化與還原一致。
9. **TC-09（每日照護負擔量化驗收標準 — 固定照護時間與執行順序）：** 測試起點統一設為 Day 1 `08:00`，初始數值 `hunger = 80, hydration = 80, mood = 85, health = 100`，僅使用免費乾糧（`+25 hunger, -2 hydration, +2 mood`）、免費飲水（`+32 hydration, +2 mood`）與每日摸頭／玩耍（`mood +3`）。每次登入照護指令於該時間點一次連續執行（執行順序：`FeedPet ➔ DrinkWater ➔ PetCat/PlayWithPet`），每日以次日 `08:00` 作為完整 24 小時日結點：
   - **情境 A（每日早晚 `08:00` 與 `20:00` 登入 2 次，每次餵 2 糧 + 2 水 + 2 次互動）：** 每日總補充 `Hunger +100`、`Hydration +120`、`Mood +28`，每日 `08:00` 日結時 `Hunger >= 80`、`Hydration >= 85`、`Mood >= 85`，`Health` 維持 `100`（零扣血）。
   - **情境 B（每日僅 `08:00` 登入 1 次，標準免費照護方案 B：3 糧 + 4 水 + 3 次互動 — 驗證低壓力長期陪伴與救援能力）：** 每日 `08:00` 依序執行 3 份免費乾糧（`+75 Hunger, -6 Hydration, +6 Mood`）➔ 4 份免費飲水（`+128 Hydration, +8 Mood`）➔ 3 次撫摸／玩耍互動（`+9 Mood`），每日總補充量為 `Hunger +75`（日衰退 `73.6`，淨變化 `+1.4`）、`Hydration +122`（日衰退 `73.6`，淨變化 `+48.4`）、`Mood +23`（日衰退 `23.0`，淨變化 `0`）（實際狀態須嚴格套用 `0~100` 上下限截斷 Clamp，不得僅以淨變化推算）。
     - **連續 60 日長期模擬驗收基準（須以 Game Core TimeEngine 實際跑完，輸出每日 `08:00` 照護前後完整數值、每日各需求跌破 40/20 時長、每日 Health 扣減／回血總量、`RecoveryState` 轉換時間與第 60 日結算數值）：**
     - **子情境 B-1（正常起始狀態：`Hunger = 80, Hydration = 80, Mood = 85, Health = 100, RecoveryState = "NORMAL"`）：**
       - Day 1 `08:00` 照護後（套用 100 上限 Clamp）：`Hunger = 100.0`、`Hydration = 100.0`、`Mood = 100.0`、`Health = 100.0`。
       - Day 2 ～ Day 60 每日 `08:00` 穩態循環：**照護前** `Hunger = 26.4`、`Hydration = 26.4`、`Mood = 77.0`、`Health = 100.0`、`RecoveryState = "NORMAL"`、`below40Hours = 0`、`below20Hours = 0`；**照護後** `Hunger = 100.0`、`Hydration = 100.0`、`Mood = 100.0`、`Health = 100.0`。
       - 每日風險監控：`Hunger` 與 `Hydration` 跌破 40 持續 `9.0` 小時（`23:00 ~ 次日 08:00`），跌破 20 持續 **0 小時**；`Mood` 跌破 40 持續 **0 小時**；每日 Health 扣減 **0**、回血 **0**。第 60 日結束（Day 61 `08:00` 照護前）維持 `Health = 100.0`、`RecoveryState = "NORMAL"`。
     - **子情境 B-2（低健康起始狀態：`Hunger = 30, Hydration = 30, Mood = 50, Health = 10, RecoveryState = "CRITICAL"` — 驗證每日一次免費照護之長期救援能力）：**
       - **Day 1 `08:00` 照護後：** `Hunger = min(100, 30 + 75) = 100.0`、`Hydration = min(100, 30 - 6 + 128) = 100.0`、`Mood = 50 + 23 = 73.0`、`Health = 10.0`（`RecoveryState = "CRITICAL"`）。
       - **Day 1 分段狀態轉換與回血（當日總回血 `+30.5`）：**
         - `08:00 ~ 10:00`（`2.0h`）：執行 `RECOVERY_BOOST (+10.0/hr)` 回血 `+20.0`，Health 升至 `30.0`；於 `10:00` 耗盡 `2.0h` Boost 額度並精確轉入 `NATURAL_RECOVERY`。
         - `10:00 ~ 10:24`（`0.4h`，此時 Mood 由 `70.5` 降至 `70.0`，滿足 `Mood >= 70`）：以 `+2.5/hr` 回血 `+1.0`，Health 升至 `31.0`。
         - `10:24 ~ 18:00`（`7.6h`，Mood 介於 `40~69` 且 `Hunger/Hydration >= 60`）：以 `+1.25/hr` 回血 `+9.5`，Health 升至 `40.5`。
         - `18:00 ~ 次日 08:00`：`Hunger/Hydration < 60` 暫停回血，且全程維持 `>= 26.4`（`>= 20`）故零扣血。Day 2 `08:00` 照護前 `Health = 10.0 + 30.5 = 40.5`、`RecoveryState = "NATURAL_RECOVERY"`。
       - **Day 2 ～ Day 4 穩態回血（已處於 `NATURAL_RECOVERY`，無 Boost，每日淨回血 `+15.5 Health/日`）：** 每日 `08:00` 照護後 Mood 均回升至 `73.0`，故 `08:00 ~ 10:24`（`2.4h`，`Mood >= 70`）回血 `2.4 × 2.5 = +6.0`，`10:24 ~ 18:00`（`7.6h`，`Mood 40~69`）回血 `7.6 × 1.25 = +9.5`，每日合計 `+15.5` 且零扣血。各日 `08:00` 照護前精確為：Day 3 `08:00` 達 `56.0`、Day 4 `08:00` 達 `71.5`、Day 5 `08:00` 達 `87.0`。
       - **Day 5 滿血重置驗證：** Day 5 `08:00` 起算（`Health = 87.0`），經 `08:00 ~ 10:24`（`2.4h × +2.5/hr = +6.0`）達 `93.0`；接續 `10:24 ~ 16:00`（`5.6h × +1.25/hr = +7.0`），於 Day 5 `16:00` 精確達成 `Health = 93.0 + 7.0 = 100.0` 並自動重置為 `RecoveryState = "NORMAL"`、`recoveryBoostAccumulatedHours = 0`。
       - **Day 6 ～ Day 60：** 全程維持 `Health = 100.0`、`RecoveryState = "NORMAL"`（每日 `08:00` 照護前 `Hunger = 26.4`、`Hydration = 26.4`、`Mood = 50.0`、`below40Hours = 0`、`below20Hours = 0`，每日 Health 扣減 `0`），證明每日一次免費照護具備完整長期救援與維持健康能力。
     - **子情境 B-3（長期僅於 `08:00` 餵食飲水但不陪伴情境驗證 — 隔離飢餓與缺水懲罰，依日間 `1.25/hr`、夜間 `0.375/hr` 實際衰退率與 TimeEngine 交點精確模擬）：** 初始 Fixture 明確指定為 `startTime = Day 1 08:00`、`hunger = 80`、`hydration = 80`、`mood = 85`、`health = 100`、`recoveryState = "NORMAL"`、`lowMoodDuration = { below40Hours: 0, below20Hours: 0 }`。若玩家連續 10 日每日僅於 `08:00` 餵 3 糧 + 3 水但不互動（因 `Hunger` 與 `Hydration` 日衰退均為 `73.6`，3 糧 + 3 水使兩者每日照護後均達 `100.0`、次日照護前均為 `26.4`，全程嚴格維持 `>= 20`，**完全隔離飢餓與缺水對 Health 及 Mood 的干擾**；每日 `08:00` 瞬間增加 `Mood +12`，隨後 24 小時基礎衰退 `Mood -23`，各日 `08:00` 照護後 Mood 依序為 Day 1: 97、Day 2: 86、Day 3: 75、Day 4: 64、Day 5: 53、Day 6: 42、Day 7: 31、Day 8: 20、Day 9: 12、Day 10: 12；須以 Game Core TimeEngine 實際模擬結果為最終驗收依據）：
       1. **階段 1（無扣血期，Day 1 `08:00` ~ Day 9.067）：** Day 5 晚間雖曾短暫跌破 40，但 Day 6 `08:00` 照護後 Mood 拉回 42（重置 `below40Hours = 0`），隨後依日間衰退率 `1.25/hr` 經 `1.6` 小時於 **Day 6.067**（Day 6 `09:36`）再次跌破 40（開始連續累計 `below40Hours`）；雖於 Day 6 末段短暫跌破 20，但 **Day 7 `08:00`** 的餵食飲水脈衝將 Mood 拉回 31，使 `below20Hours` 立即歸零重置（`below40Hours` 則持續累計）；直到 **Day 8 `08:00`** 脈衝後 `Mood = 20`（重置 `below20Hours = 0`）隨即再次跌破 20，才開始連續累計 `below20Hours`。在 `below40Hours` 未滿 `72h` 前全程零扣血。
       2. **階段 2（一般低落扣血期，Day 9.067 ~ Day 10.000）：** 當 **Day 9.067**（Day 9 `09:36`）`below40Hours` 精確跨越 `72.0` 小時後（嚴格 `> 72.0`）且 `below20Hours` 尚未超過 `48.0` 小時（`<= 48.0`）之區間（共 **`22.4` 小時**），從該交點之後的時間區段開始啟動 **`-0.05/hr`** 緩慢扣血（此階段累計扣除 **`1.12`** 點 Health）。
       3. **階段 3（嚴重低落扣血期與 40 安全地板，Day 10.000 起）：** 當 **Day 10.000**（Day 10 `08:00` 結算交點）`below20Hours` 精確跨越 `48.0` 小時後（嚴格 `> 48.0`），從該交點之後的時間區段開始切換為 **`-0.1/hr`**（每日 `-2.4` 點 Health，取代 `-0.05/hr` 不疊加），且受 `Health >= 40` 安全地板保護（絕不會因不陪伴而進入 `CRITICAL` 或死亡），玩家回來陪伴玩耍與使用商品即可輕鬆回滿。
   - **情境 C（連續 3 日未登入後的初始救援，以及後續每日早晚照護恢復驗收 — 方案 A 持續照護劇本）：** 初始救援階段模擬玩家連續 3 日未登入後，於 Day 1 `08:00` 返回並執行一次初始救援照護（登入時貓咪處於 `Hunger = 0, Hydration = 0, Mood = 0, Health = 10, recoveryState = "CRITICAL"`）。玩家於 Day 1 `08:00` 連續執行初始救援照護（3 免費乾糧 + 3 免費飲水 + 2 凍乾原肉丁零食 + 10 次陪伴互動；依 §8.C.3 規則，超過每日 25 積分上限後 `mood +3` 照常生效），照護後立即為 `Hunger = 0 + (3×25) + (2×8) = 91 (>= 60)`、`Hydration = 0 - (3×2) + (3×32) - (2×1) = 88 (>= 60)`、`Mood = 0 + (3×2) + (3×2) + (2×14) + (10×3) = 70 (>= 70)`。
     - **階段 1（初始救援與 2 小時急速脫險）：** 經過 2 小時（Day 1 `08:00 ~ 10:00`）`RECOVERY_BOOST (+10.0/hr)`，`Health` 從 `10` 恢復至 `30.0`（於 `10:00` 耗盡 `2.0h` Boost 額度並精確轉為 `NATURAL_RECOVERY`）。
     - **階段 2（自 Day 1 `20:00` 起之每日早晚持續恢復與自然回血暫停規則）：** 自 Day 1 `20:00` 起，每日固定於 `08:00` 與 `20:00` 各執行 2 份免費乾糧、2 份免費飲水及 2 次互動照護（單次補充 `Hunger +50`、`Hydration +60`、`Mood +14`），直到 `Health` 達到 `100`。
     - **完整 24 小時（含夜間）Recovery 計算要求：**
       1. 每次照護後，`TimeEngine` 必須依照日夜時段切割，逐段計算需求衰退、Mood 變化及 Health Recovery。
       2. `Hunger < 60` 或 `Hydration < 60` 時，暫停 `NATURAL_RECOVERY`；當兩者均恢復至 `60` 以上時，立即依當下 Mood 區間恢復回血。
       3. **夜間 `23:00 ~ 07:00` 不得因為是夜間而自動暫停 Recovery。** 只要 `Hunger`、`Hydration` 符合門檻且 `RecoveryState` 允許回血，就必須依當下 Mood 區間持續恢復。
       4. 每次 `08:00` 與 `20:00` 照護指令必須先完成此前時間區間的模擬，再依序執行 `FeedPet ➔ DrinkWater ➔ PetCat/PlayWithPet`。
       5. `Health` 達到 `100` 時，立即 Clamp 為 `100`，`RecoveryState` 重置為 `NORMAL`，`recoveryBoostAccumulatedHours` 歸零。
       6. 測試輸出必須完整記錄：(a) 每日 `08:00`、`20:00` 照護前後的 `Hunger`、`Hydration`、`Mood`、`Health`；(b) 每個日夜區段的起訖時間、各數值、`RecoveryState`、實際回血時數及回血量；(c) 每日 `Hunger < 60` 或 `Hydration < 60` 的起訖時間及累積暫停時數；(d) `RecoveryState` 每次轉換的精確時間；(e) `Health` 首次達到 `100` 的精確日期與時間。
     - **逐段實際模擬參考時間表（最終驗收以 Game Core TimeEngine 實際執行輸出為準）：**
       - **Day 1 `08:00 ~ 10:00`（`2.0h`，日間）：** `RECOVERY_BOOST (+10.0/hr)` 回血 `+20.0` ➔ `Health = 30.0`（`10:00` 轉入 `NATURAL_RECOVERY`；結束時 `Hunger 83`、`Hydration 80`、`Mood 67.5`）。
       - **Day 1 `10:00 ~ 15:00`（`5.0h`，日間）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+6.25` ➔ `Health = 36.25`（`15:00` 時 `Hydration` 降至 `60`）。
       - **Day 1 `15:00 ~ 15:45`（`0.75h`，日間）：** `Hydration < 60`（`15:00` `Hydration` 降至 `60`、`Hunger` 為 `63`），**`NATURAL_RECOVERY` 開始暫停**（`15:45` 時 `Hunger` 亦降至 `60.0`、`Hydration` 為 `57.0`、`Mood` 為 `60.3125`、`Health = 36.25`）。
       - **Day 1 `15:45 ~ 20:00`（`4.25h`，日間）：** `Hunger` 與 `Hydration` 均 `< 60`，**`NATURAL_RECOVERY` 持續暫停**（Day 1 累積暫停 `5.0h`：`Hydration < 60` 為 `15:00 ~ 20:00` 共 `5.0h`、`Hunger < 60` 為 `15:45 ~ 20:00` 共 `4.25h`；結束時 `Hunger 43`、`Hydration 40`、`Mood 55.0`、`Health = 36.25`）。
       - **Day 1 `20:00` 照護後：** `Hunger = 93`、`Hydration = 100`、`Mood = 69.0`、`Health = 36.25`。
       - **Day 1 `20:00 ~ 23:00`（`3.0h`，日間）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+3.75` ➔ `Health = 40.0`（結束時 `Hunger 81`、`Hydration 88`、`Mood 65.25`）。
       - **Day 1 `23:00 ~ Day 2 07:00`（`8.0h`，夜間持續回血）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+10.0` ➔ `Health = 50.0`（結束時 `Hunger 71.4`、`Hydration 78.4`、`Mood 62.25`）。
       - **Day 2 `07:00 ~ 08:00`（`1.0h`，日間）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+1.25` ➔ `Health = 51.25`（照護前 `Hunger 67.4`、`Hydration 74.4`、`Mood 61.0`）。
       - **Day 2 `08:00` 照護後：** `Hunger = 100`、`Hydration = 100`、`Mood = 75.0`、`Health = 51.25`。
       - **Day 2 `08:00 ~ 12:00`（`4.0h`，日間）：** 需求均 `>= 60`、`Mood >= 70` (`+2.5/hr`) 回血 `+10.0` ➔ `Health = 61.25`（`12:00` 時 `Mood` 降至 `70.0`）。
       - **Day 2 `12:00 ~ 18:00`（`6.0h`，日間）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+7.5` ➔ `Health = 68.75`（`18:00` 時 `Hunger/Hydration` 均降至 `60.0`）。
       - **Day 2 `18:00 ~ 20:00`（`2.0h`，日間）：** `Hunger/Hydration < 60`，**`NATURAL_RECOVERY` 暫停 `2.0h`**（結束時 `Hunger 52`、`Hydration 52`、`Mood 60.0`、`Health = 68.75`）。
       - **Day 2 `20:00` 照護後：** `Hunger = 100`、`Hydration = 100`、`Mood = 74.0`、`Health = 68.75`。
       - **Day 2 `20:00 ~ 23:00`（`3.0h`，日間）：** 需求均 `>= 60`、`Mood >= 70` (`+2.5/hr`) 回血 `+7.5` ➔ `Health = 76.25`（結束時 `Hunger 88`、`Hydration 88`、`Mood 70.25`）。
       - **Day 2 `23:00 ~ 23:40`（`2/3 h`，夜間持續回血）：** 需求均 `>= 60`、`Mood >= 70` (`+2.5/hr`) 回血 `+1.6667` ➔ `Health ≈ 77.9167`（`23:40` 時 `Mood` 降至 `70.0`）。
       - **Day 2 `23:40 ~ Day 3 07:00`（`22/3 h`，夜間持續回血）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+9.1667` ➔ `Health ≈ 87.0833`（結束時 `Hunger 78.4`、`Hydration 78.4`、`Mood 67.25`）。
       - **Day 3 `07:00 ~ 08:00`（`1.0h`，日間）：** 需求均 `>= 60`、Mood `40~69` (`+1.25/hr`) 回血 `+1.25` ➔ `Health ≈ 88.3333`（照護前 `Hunger 74.4`、`Hydration 74.4`、`Mood 66.0`）。
       - **Day 3 `08:00` 照護後：** `Hunger = 100`、`Hydration = 100`、`Mood = 80.0`、`Health ≈ 88.3333`。
       - **Day 3 `08:00 ~ 12:40`（`14/3 h`，日間）：** 需求均 `>= 60`、`Mood >= 70` (`+2.5/hr`) 回血 `+11.6667` ➔ 於 **Day 3 `12:40`** 精確達成 **`Health = 100.0`**（此時 `Hunger ≈ 81.33`、`Hydration ≈ 81.33`、`Mood ≈ 74.17`），立即 Clamp 為 `100` 並重置為 `RecoveryState = "NORMAL"`、`recoveryBoostAccumulatedHours = 0`。
10. **TC-10（個體父母真實遺傳模型、一胎 3～5 隻、彩蛋與 R1 防盲抽，v2.1.30 新增）：**
    - 驗證 `preset-parents.v1.json` 通用不變量（6 品種皆含公／母、公貓無三花／玳瑁、無相容規則衝突與無稀有突變），且不與特定父母名字或固定隻數寫死耦合。
    - 使用獨立固定種子序列（1,000 組）驗證：每胎隻數吻合 3 隻 `30% ± 5%`、4 隻 `40% ± 5%`、5 隻 `30% ± 5%`；子代性別吻合 `50%` 公／`50%` 母（`± 5%`）。
    - 驗證真實孟德爾毛色、毛長、眼色、鼻頭／肉球與骨架遺傳：三花母貓（`O/o`）生出之正常公貓拆色吻合 `50%` 橘系／`50%` 非橘系（`± 5%`）；雙純合稀釋（`dd × dd`）100% 表現稀釋色；重點色基因 `CC × cscs`（0%）、`Ccs × cscs`（50% ± 5%）、`cscs × cscs`（100%）；毛長基因 `ll × ll` 100% 長毛且一般長尾為 `fluffy_plume`、`Ll × Ll` 長毛 `25% ± 5%`；鼻頭與肉球顏色 100% 吻合基因型確定性對照；E1 具雙色基因條件之公貓 XXY 彩蛋觸發率吻合 `2%` 合理統計區間並輸出對應 `easterEggs` 標記；眼色符合真實生物學（`cs/cs` 非純白 100% `sapphire`、`W/-` 35% `sapphire` / 15% `heterochromia_blue_gold` ± 5%、`S/-` 非白非重點 5% `sapphire` / 5% `heterochromia_blue_gold` ± 3%、一般無白貓 `w/w + C/- + s/s` 0% 藍眼與 0% 異色瞳，且對稱多基因光譜 `(0,2)` 吻合 `25%` 綠 / `50%` 琥珀 / `25%` 古銅 `± 5%`）；雙曼赤肯個體模式吻合真實孟德爾 `66.7% ± 5%` 短腿 / `33.3% ± 5%` 正常，且非曼赤肯／非加菲雙親 0% 憑空產生 `short_legs` 或 `flat_face`。
    - 驗證領養預覽契約 `AdoptionKittenPreview` 僅輸出 `hasHiddenQuirks: boolean`，不含 `quirks` 陣列或數量；驗證 R1 每日 3 胎上限、跨日重置、時鐘回撥不重置、用完第 3 胎仍可領養最後一胎，以及 `AdoptionSlotPolicy` 帳號總免費擁有上限計算正確；同時確認既定 `TC-01`、`TC-02` 100% 零破壞通過。

### 8.E.3 Mood-Health 混合模式專屬自動化驗收測試清單 (`TC-MH-01 ~ TC-MH-12`)

1. **TC-MH-01（Mood 40+ 無扣血）：** 驗證 `Mood = 50` 持續 7 天，`Health` 維持 `100`，`below40Hours` 與 `below20Hours` 均保持 `0`。
2. **TC-MH-02（Mood 20~39 緩慢扣血與 72h 門檻）：** 驗證 `Mood = 30` 時，前 72 小時 `Health` 不扣減；超過 72 小時後每小時扣減 `0.05` Health。
3. **TC-MH-03（Mood 0~19 扣血與 48h 門檻）：** 驗證 `Mood = 10` 時，前 48 小時 `Health` 不扣減；超過 48 小時後每小時扣減 `0.1` Health（不與 `-0.05` 疊加）。
4. **TC-MH-04（Health 40 安全地板 — 隔離測試）：** 在保持 `Hunger >= 60` 且 `Hydration >= 60`（確保不觸發飢餓／缺水扣血）的前提下，設定初始 `Health = 40.5` 且 `Mood = 10` 持續滿 `48h` 後再推進 10 小時，驗證當 `Health` 降至 `40.0` 的交點時 `MoodHealthPenalty` 扣減量強制歸 0，最終 `Health` 精確停在 `40.0`，絕不降至 `39.95` 或低於 `40`。
5. **TC-MH-05（低心情扣血與飢餓扣血獨立疊加、40 地板邊界與 10 下限斷言）：** 測試起點設為 Day 1 `08:00`，初始狀態明確指定為 `health = 50.0`、`hunger = 10.0`（`< 20`，單獨觸發 `-2.0/hr` 飢餓扣血）、`hydration = 100.0`（全程維持 `>= 20`，隔離缺水影響以僅測 `hunger < 20`）、`mood = 10.0`（`< 20`），且低心情計時器起始位於門檻邊界 `lowMoodDuration = { below40Hours: 72.0, below20Hours: 48.0 }`（依 §8.C.1 規則，推進時間使 `below20Hours > 48.0` 時立即自跨過 48 小時門檻後起算 `-0.1/hr`，非將等於 48 視為已超過門檻）。連續推進 **20.0 小時**（Day 1 `08:00` ➔ Day 2 `04:00`，結束時 `hydration = 34.0 >= 20`）：(1) **階段 1（`0 ~ 10/2.1 ≈ 4.7619` 小時）**：`health > 40` 區間內總扣血速度為 `-2.1/hr`，於約 `4.7619` 小時精確抵達 `health = 40.0`；(2) **階段 2（`4.7619 ~ 19.7619` 小時，共 `15.0` 小時）**：抵達 `health = 40.0` 交點後，`MoodHealthPenalty` 立即停止（變為 `0`），僅 `hunger < 20` 繼續以 `-2.0/hr` 扣血，使 `health` 正常跌入 `CRITICAL`（`< 40`）並於累計約 `19.7619` 小時精確抵達保護下限 `health = 10.0`；(3) **階段 3（`19.7619 ~ 20.0` 小時）**：斷言 `20.0` 小時結束時 `health` 嚴格維持於保護下限 `10.0`，不得低於 `10`。
6. **TC-MH-06（Mood 恢復時立即重置計時器）：** 驗證 `below40Hours` 累計至 50 小時後，透過撫摸使 `Mood` 升至 45，`below40Hours` 立即歸零；再次降至 30 時需重新累計 72 小時才開始扣血。
7. **TC-MH-07（`NATURAL_RECOVERY` 分級速度 `Mood >= 70`）：** 驗證處於 `NATURAL_RECOVERY` 且 `Hunger >= 60, Hydration >= 60, Mood = 75` 時，恢復速度為 `+2.5/hr`。
8. **TC-MH-08（`NATURAL_RECOVERY` 分級速度 `Mood 40~69`）：** 驗證處於 `NATURAL_RECOVERY` 且 `Hunger >= 60, Hydration >= 60, Mood = 50` 時，恢復速度為 `+1.25/hr`。
9. **TC-MH-09（`NATURAL_RECOVERY` 暫停 `Mood < 40`）：** 驗證處於 `NATURAL_RECOVERY` 且 `Hunger >= 60, Hydration >= 60, Mood = 30` 時，恢復暫停（`+0/hr`）。
10. **TC-MH-10（離線模擬分段一致性）：** 驗證一次模擬 120 小時（跨越 72h 低心情門檻與 40 安全地板）與分 10 次每次 12 小時模擬，最終 `Health`、`Mood`、`lowMoodDuration` 結果誤差 `< 1e-9`。
11. **TC-MH-11（存檔與讀檔持久化）：** 驗證 `lowMoodDuration`（`below40Hours` 與 `below20Hours`）跨越存檔與重啟生命週期時完整保留並正確續算（以下數值為測試 fixture，非新增遊戲規則或調整門檻）：
    - **測試前置狀態（Fixture）：** 測試起點設為 Day 1 `08:00`，`health = 100`、`mood = 10`（確保推進期間維持 `Mood < 20`，兩項計時器同步累加）、`hunger = 80`、`hydration = 80`（隔離飢餓／缺水干擾），且 `lowMoodDuration = { below40Hours: 55.5, below20Hours: 23.5 }`。
    - **測試步驟與斷言：** (1) 建立上述初始狀態；(2) 寫入存檔；(3) 關閉並重新載入存檔；(4) 斷言讀檔後 `below40Hours === 55.5` 且 `below20Hours === 23.5`（誤差 `< 1e-9`）；(5) 推進模擬時間 `1.0` 小時；(6) 斷言推進後 `below40Hours === 56.5` 且 `below20Hours === 24.5`（由原累積值續算而非歸零，誤差 `< 1e-9`）。
    - **分階段 Adapter 執行時程：** Phase A 以 JSON Adapter 執行 `TC-MH-11`（不要求提前實作 SQLite）；Phase C 待 SQLite Adapter 完成後，以相同測試案例與驗收條件執行；兩種 Adapter 皆須保證 `lowMoodDuration` 之序列化與反序列化結果完全一致。
12. **TC-MH-12（夜間係數不影響低心情扣血）：** 驗證夜間 (`23:00~07:00`) 觸發低心情扣血時，扣血速率維持 `-0.05/hr` 或 `-0.1/hr`，不受 `0.3` 時段係數減免。

### 8.E.4 貓碗專屬自動化驗收測試清單 (`TC-BOWL-01 ~ TC-BOWL-07`，v2.1.35 新增)

1. **TC-BOWL-01（開始、停止與放入）：** 三種食性於 §8.C.4 門檻精確開始與停止；`high`（開始 `75`、停止 `95`）於 `hunger = 30` 放入 3 份免費乾糧，依 `30 → 55 → 80 → 100` 吃 3 份（`80` 未達停止門檻 `95`，故續吃第 3 份），`selfFeedingStats.meals` 增加 `1`；於 `hunger = 76` 放入 3 份，高於開始門檻不吃，仍為 3 份，`meals` 不增加（v2.1.42 修訂）；生病時採 `low` 門檻，`hunger = 30` 放入 3 份免費乾糧吃 2 份至 `80`；`EmptyBowl` 清空、不退庫存、不計照顧；放入情形表逐格正確，包含扣庫存與不生效。
2. **TC-BOWL-02（新鮮度與效果）：** 驗證 `freshness` 為 `100`、`70`、`50`、`30` 與略低於 `30` 時的飽食、水分、心情與份數；免費乾糧心情依序為 `+4`、`+2.8`、`+2`、`+1.2`、不吃。`dull` 於 `50` 不為 `true`、低於 `50` 為 `true`。
3. **TC-BOWL-03（分段一致）：** 含吃喝、日夜邊界、新鮮度交點，以及 `health` 由 `40` 以上跌破 `40` 的 72 小時推進，一次補算與任意分段補算誤差 `< 1e-9`。
4. **TC-BOWL-04（Care Pause）：** 暫停期間需求與新鮮度皆不變、貓不吃喝，解除後接續；暫停前放入與暫停中補入的混合情形，新鮮度不超過 `100`。
5. **TC-BOWL-05（相容與食性）：** 缺少新欄位的既有存檔載入後兩碗為 `null`，外觀、個性、需求、積分不變；同一 `seed` 食性恆定，1,000 組種子的比例為 `25%`／`50%`／`25%`（`± 5%`）；存檔重新載入後，於同一時間點再次放入並吃喝，`meals`／`drinks` 不重複增加；已有次數但缺少 `lastMealAt`／`lastDrinkAt` 的存檔，載入後次數不變，下一次吃喝加 `1` 並寫入時間戳；`TC-01`、`TC-02` 不變。
6. **TC-BOWL-06（365 天照護負擔）：** 9 種食性組合各跑一次。Day 1 `08:00` 起始 `hunger = 80`、`hydration = 80`、`mood = 85`、`health = 100`、兩碗為空；每次照顧依序放免費乾糧、放免費飲水、再互動。(1) 每日 `08:00` 或 `20:00` 照顧一次並互動 `2` 次或 `3` 次，以及每日 `12:00` 照顧一次並互動 `3` 次，健康全程 `100`；(2) 每日 `23:30` 或 `00:30` 照顧一次並互動 `3` 次，健康不低於相同時刻以 `FeedPet` 3 次、`DrinkWater` 4 次直接照顧的結果（容差 `0.1`）；(3) 每日 `08:00` 照顧但完全不互動者，心情須持續低落，健康不得維持 `100`。（v2.1.42：須以新門檻實跑；結果與上述預期不符時停下回報，不改預期值。）
7. **TC-BOWL-07（睡眠）：** 夜間數值抵達開始門檻，或睡眠中放入且數值 `<=` 開始門檻時，依序播 `waking`、`eat`（傲嬌貓吃免費乾糧時依機率在中間播撇頭），再回到睡眠；未經 `waking` 不得由 `sleep` 直接進入 `eat`；`mood < 45` 時演出不被 Priority 60 搶佔；期間的玩家互動於演出後執行；睡眠中不因食物不新鮮而醒來或撇頭。

### 8.E.5 連續照顧獎勵專屬自動化驗收測試清單 (`TC-CARE-01 ~ TC-CARE-03`，v2.1.35 新增)

1. **TC-CARE-01（計數與發放）：** 連續照顧 9 天，僅於第 3、6、9 天三項湊齊的當下各給 `+60`；三項任缺一項、只簽到或只靠貓自己吃喝的日子不計；第 2 天後缺 1 天，次日從 `1` 重新計；當日互動積分已滿 `25` 時仍發放 `+60`；背包食物已滿碗、庫存為 `0` 時再放同商品：新鮮度 `>= 30` 仍計為當天已給食物；新鮮度 `< 30` 則被拒絕，不計，且碗內不變。
2. **TC-CARE-02（Care Pause）：** 第 1、2 日完成照顧，第 3 日啟用暫停、第 8 日解除：第 8 日或第 9 日完成照顧即為第 3 天並發放，第 10 日才完成則為第 1 天；改於第 4 日啟用（第 3 日未照顧，已中斷）者，解除後從 `1` 起算；暫停期間的指令不計。
3. **TC-CARE-03（防重複與相容）：** 同日重複、時鐘回撥、本地日期倒退皆不計，且不覆寫當日已記錄的進度；兩次發放相隔不足實際 `48` 小時不發放；缺少 `careStreak` 的既有存檔載入後採預設值，積分不變；存讀檔後天數一致。

### 8.E.6 家門專屬自動化驗收測試清單 (`TC-DOOR-01 ~ TC-DOOR-07`，v2.1.37 新增，v2.1.39 增修)

1. **TC-DOOR-01（機率）：** §8.B.4 表列三例的 `pNature`、`pWhim`、基礎機率與出門機率誤差 `< 1e-9`；好奇 `40`、慵懶 `85`、`mood = 30` 時 `pNature` 為下限 `0.05`、基礎機率 `0.0975`、出門機率 `0.195`；`mood` 於 `40`、`70` 的邊界正確。同一 `seed` 與 `slot` 結果恆定；三例各以測試內固定的 `seed` 與起始 `slot` 取 100,000 個連續時段，**每一例各自**的出門比例與該例出門機率相差不超過 1 個百分點。
2. **TC-DOOR-02（條件）：** 第 3 點各情況單獨成立時不出門且 `lastCheckedSlot` 不變；三種食性的開始門檻與 `40` 的邊界正確；數值高於 `40` 且已到開始門檻時，對應碗有可吃的東西（新鮮度 `>= 30`）才不出門，碗空或新鮮度 `< 30` 時不因此受阻；判定前先推進到當下，期間變餓、生病或跨日時以推進後的狀態為準；`23:00~07:00` 可以出門；App 在前景時不判定。
3. **TC-DOOR-03（時段）：** 同一時段多次離開 App 只判定一次；跨時段、時鐘回撥、App 關閉數小時後重開的行為正確，錯過的時段不補做；玩家叫回後 30 分鐘內不出門（12:29 叫回時，12:30 起的時段不判定，13:00 可判定），期間手動放養再回家吃喝也不縮短時段冷卻（`TC-DOOR-07` 之再出門不屬時段判定）；`lastCheckedSlot` 不會變小，為 `null` 時遇時鐘回撥也不判定；時間恢復且 `slot > lastCheckedSlot` 後恢復判定；系統拒絕啟動時不重試。
4. **TC-DOOR-04（回家吃喝）：** 上鎖與沒上鎖時，放養中的貓抵達開始門檻且碗內新鮮皆會回家；空碗或不新鮮不回家；放養中放入貓碗且當下會吃時回家；觸碰、拖曳或 Priority 90 結束後才離開畫面，Priority 100 不延後；需求、健康、碗內份數與 `selfFeedingStats` 和同條件下一直在家的貓完全相同；吃完後上鎖者留在家，沒上鎖者依 `TC-DOOR-07` 再出門。
5. **TC-DOOR-05（相容）：** 缺少 `homeDoor` 的既有存檔載入後為上鎖，其餘狀態不變；存讀檔後家門與時段一致；`TC-01`、`TC-02` 不變。
6. **TC-DOOR-06（開門提示）：** Android 領養完成第一次進主房間顯示一次；「打開家門」切換為沒上鎖，「先不要」維持上鎖；未授權懸浮窗時先引導授權，拒絕則維持上鎖；已領養的舊貓與網頁版不顯示。
7. **TC-DOOR-07（吃完再出門）：** 沒上鎖的貓回家吃喝後，停留 §8.B.4 第 6 點的隨機分鐘數後出門，不擲機率，時段已用掉也出門，且不另外用掉時段；第 3 點任一成立時留在家；App 在前景時不出門，下次進入背景時檢查一次；App 已關閉不補做；系統拒絕啟動時不重試。

### 8.E.7 放下、轉身與心情愛心驗收測試清單（v2.1.39 新增）

1. **TC-PUT-01（白天放下）：** 著地後站 `1,500 ms`、走 `4,000 ~ 6,000 ms`（不能走時站立），著地起 `20,000 ms` 內不出現 `cat_loaf`、`side_sleep`、`belly_roll`、`yawn`；期間再次放下重新起算。
2. **TC-PUT-02（高處放下，僅 Android 桌面放養）：** 先生氣 `4,000 ms`，結束後套用放下後行為，`20,000 ms` 自生氣結束起算。
3. **TC-PUT-03（夜間放下）：** 站 `1,500 ms`、走 `4,000 ms` 後回到 `sleep`，不播 `waking`，數值與積分不變。
4. **TC-PUT-04（不受影響）：** 跳躍落地、啟動落下、旋轉螢幕、平台消失不套用；Priority 100、90、一般需求提醒與玩家互動照原規則搶佔。
5. **TC-TURN-01（原地轉身）：** 起步 `600 ms`、折返 `900 ms`，全程腳不離地、不壓扁彈跳、不揚塵。
6. **TC-HEART-01（心情愛心）：** `mood` 於 `70` 的邊界正確；夜間、睡眠、非待機或已有其他圖示時不出現；同一 `seed` 與 `slot` 結果恆定；不影響行為與出門亂數、數值與積分；圖示變化不使動作重播。

### 8.E.8 貓砂盆驗收測試清單（`TC-LITTER-01 ~ TC-LITTER-10`，v2.1.41 新增）

1. **TC-LITTER-01（攝取累計）：** 四種吃喝方式皆累計；只計套用上限 `100` 之後的實際增加值（例：`hydration = 90` 時補 `+25` 只計 `10`）；效果為負值或 `0` 不計、不扣累計；主食罐的水分計入 `bladder`；自然衰退不影響累計。
2. **TC-LITTER-02（產生）：** `bladder = 0` 時實際增加 `30` 排入 1 筆尿尿且 `bladder = 0`；增加 `75` 排入 2 筆且剩 `15`；`bowel` 累計滿 `75` 排入 1 筆便便且剩 `0`；`29`、`74` 不排入；`pending` 滿 `64` 筆時不再排入；`dueAt` 分別為吃喝時間 `+2`、`+8` 小時。
3. **TC-LITTER-03（上廁所）：** `dueAt` 前 `1 ms` 無變化，到達時次數 `+1`、事件時間為 `dueAt`；同時間先尿尿後便便；`dirtySince` 為盆變髒的第一筆 `dueAt`，之後不更新；次數不超過 `99`；其他數值、積分、照顧天數、家門與睡眠不變。
4. **TC-LITTER-04（清理）：** 清理後次數為 `0`、`dirtySince = null`，事件帶清理前次數；`bladder`、`bowel`、`pending` 不變；不給積分、不加心情、不喚醒貓；乾淨時拒絕 `LITTER_BOX_ALREADY_CLEAN`。
5. **TC-LITTER-05（過久）：** `dirtySince` 起 `24` 小時前 `1 ms` 不是 `overdue`，滿 `24` 小時是；清理後解除；健康、心情與積分和未過久時相同。
6. **TC-LITTER-06（Care Pause）：** 暫停期間不上廁所；解除時 `pending[].dueAt` 與 `dirtySince` 延後暫停時長；暫停中可清理。
7. **TC-LITTER-07（分段不變）：** 同一段期間一次推進與任意分段推進的 `litterBox` 與事件相同。
8. **TC-LITTER-08（存檔）：** 缺少 `litterBox` 的既有存檔以預設值載入、其餘狀態不變；`schema_version = 2`；第 8.C.5 節第 9 點列出的不合法內容皆拒絕；存讀檔後結果一致；新領養的貓為預設值。
9. **TC-LITTER-09（隨機）：** 加入本功能後隨機數消耗順序不變，`TC-01`、`TC-02` 結果不變。
10. **TC-LITTER-10（畫面）：** 四種圖正確；髒了與乾淨時選單都只有「清理」；點擊範圍不與食物碗、貓門重疊；前景閒置時播放如廁演出，睡覺、互動中、外出與回到前景補算時不播放；`overdue` 顯示提示。

### 8.E.9 居家生活驗收測試清單（v2.1.42 新增）

1. **TC-MEAL-01（門檻與放入）：** 三種食性依 §8.C.4 新門檻開始與停止；放入當下高於開始門檻不吃；生病採 `low` 門檻，主人陪吃到 `>= 80` 不變。
2. **TC-MEAL-02（少量多餐模擬）：** 每天補碗 `1`、`2`、`4` 次三種情境各模擬 `14` 天，`normal` 食性每天自己吃 `2～4` 次，三種情境的平均次數差距不超過 `1` 次。補碗時間：1 次為 `09:00`；2 次為 `09:00`、`21:00`；4 次為 `09:00`、`13:00`、`17:00`、`21:00`；每次食物與水都補滿，不新鮮的先倒掉。
3. **TC-BODY-01（熱量與體質）：** 熱量公式與一份克數正確，飲水為 `0`；同一 `seed` 體質恆定，1,000 組種子易胖比例為 `25% ± 5%`；不消耗其他亂數。
4. **TC-BODY-02（累積與等級）：** 自己吃、放入當下吃依實際增加比例計，`FeedPet` 固定 `1`；消耗、陪玩每日上限 `5` 次、Care Pause 中的吃喝與陪玩不計、一次跨到 `level 2` 只發一個 `0` 到 `2` 事件並視為已到 `level 1`、體型不改寫 `PetAppearance`、`0～15000` 範圍、升降級四個邊界與 `BodyLevelChanged` 正確。
5. **TC-BODY-03（一致與相容）：** 分段推進結果一致；Care Pause 凍結；缺少 `body` 的存檔以預設值載入；需求、健康、積分、出門與作息不受影響。
6. **TC-BALL-01（三種機率）：** 在家、外出、睡覺三式的機率、上下限、夜間減半與種子正確；生病時睡覺 `p = 0`。機率適用所有玩具，只有毛線球一定滾；放養中工具列玩具可用；外出答應後結束桌面顯示、`PetReturnedHome` 原因為 `toy`、記日記、不發通知，停留後可再出門；因玩具回家不佔用、不改變任何出門時段。
7. **TC-BALL-02（打擾）：** `10` 秒內第 4 次打擾觸發一次，心情 `−3` 且不低於 `40`；原本 `<= 40` 不扣；同一段睡眠（夜間至下一個 `07:00`，其他時段 `2` 小時，邊界前後）`p = 0`，每滿 4 次再套用；重開 App 重算；生病不計。由 `PlayToy` 判定；摸摸與戳貓不計入；生氣的動畫、優先級與時長沿用既有。
8. **TC-STAY-01（停留時間）：** 三個區間與邊界（`curiosity − laziness` 為 `20`、`−20`）正確，同一 `seed` 與回家時間結果恆定。自回家時間點起算，毫秒連續取值。
9. **TC-TRAIT-01（發掘）：** 剛領養只顯示最高一項（只從親人、好奇、慵懶、傲嬌選）；同日多次算 1 天，第 3 個不同日期揭露並發出 `TraitRevealed`；陪玩冷卻中答應玩球仍計好奇 1 天；剛領養同分時依既有個性文字排序；易胖體質於第一次 `level 1` 直接揭露。小怪癖（含 `sun_bather`）於行為第一次出現即寫入 `discoveredQuirks` 並發出 `TraitRevealed`，不需累積 3 天。
10. **TC-TRAIT-02（相容）：** 既有存檔已揭露的食性與小怪癖維持揭露；缺少 `traitDays` 可載入，食慾或愛喝水累計已滿 3 次者補記 `lastSimulatedAt` 本地日期與前 2 日並視為已揭露。原命名畫面已顯示過的前 2 項個性以相同的 3 個日期補記為已揭露，其他特徵從零累計。v2.1.44 起 `cursor_hunter`、`treat_lover`、`shy_observer` 依 §8.B.5 第 8 點揭露。
11. **TC-DIARY-01（日記）：** 事件時間為發生時間（含離線補算）、同類 `10` 分鐘內合併、`3`／`7` 天保留、換貓與重置清空、損壞視為空。玩家手動放養也記入日記。v2.1.44：打開只展開今天，其餘點一下展開；打盹、自己玩球、撒嬌合成每天一行且次數正確；既有日記可照常讀取。
12. **TC-HOME-01（開著 App）：** 放養中 App 進前景收起、離開後原位置恢復，不改變放養狀態、不觸發回家；首頁不畫貓並顯示說明；放養中貓門可切換。
13. **TC-HOME-02（窗外與啟動）：** 日出（含）與日落（不含）的邊界正確；台北、高緯度、南半球與日光節約時間各至少一例，與公開日出日落時刻相差不超過 `5` 分鐘；時區舊名稱可查到；取不到時區、查無對應或時差不符時用 `06:00～18:00`；永晝整天白天、永夜整天晚上；跨越日出、日落與換日時自動更新；不要求權限、不連網。剪影、呼吸與 💤 只隨貓是否睡著；手機與網頁啟動皆無載入文字；快取重用、識別鍵改變或損壞時重新合成；不出現兩隻貓。
14. **TC-HOME-03（碗的畫面）：** 新鮮度 `50`、`30` 邊界的變色、波浪線與驚嘆號正確；水碗沒有波浪線；減少動態時靜止。
15. **TC-HOME-04（通知與引導）：** 回家日記一律記錄；有權限才發通知、夜間靜音、不新增權限詢問；放養泡泡只出現到點過為止；新手引導每步可跳過、可重新叫出。通知只在貓自己回家吃喝且 App 不在前景時發送；引導僅第一次命名完成後自動出現一次，既有玩家不自動出現，網頁略過放養與貓門兩步；首次「打開家門」提示排在引導後；放養泡泡在引導結束且從未放養過時才出現。
16. **TC-HOME-05（格線）：** 重啟後套用上次格線；無紀錄或無效用 `4×6`。
17. **TC-HOME-06（領養提前做圖）：** 進入命名畫面即在背景開始製作；確認命名後貓家沿用同一次結果、不重做；返回上一步或改選時取消並釋放、不留下檔案；製作失敗仍可命名與領養，進貓家時重試；命名畫面輸入不卡頓；「愛你，喵定了！」畫面至少 `2.5` 秒、最久 `15` 秒；手機與網頁一致。

### 8.E.10 自主行為驗收測試清單（v2.1.44 新增）

1. **TC-AUTO-01（待機關聯）：** 臥息 `20,000 ~ 60,000 ms`，其他動作時長不變；臥息與各動作不連續重複；跑完 `120,000 ms` 內不再跑；吃完飼料 `80%` 臥息，只喝水不適用。
2. **TC-AUTO-02（打盹）：** `laziness` 為 `0`、`100` 時機率 `0.15`、`0.35`；時長、醒後 `20` 分鐘、進前景 `30` 秒的邊界正確；餓、渴、生病與夜間不打盹；各種互動皆立即醒來並反應，不提示先叫醒、不扣心情、不計打擾；不顯示 💤、房間不變暗。
3. **TC-AUTO-03（自己玩球）：** 權重、`20%` 只看、`10` 分鐘 `2` 次後停 `30` 分鐘；數值、積分、照顧紀錄與陪玩次數不變；桌面不出現。
4. **TC-AUTO-04（撒嬌）：** `affection` 為 `0`、`100` 時機率 `0.25`、`0.60`；`mood` 於 `45` 的邊界；生氣結束後 `tsundere` 為 `0`、`50`、`100` 時各 `2`、`3.5`、`5` 分鐘內不撒嬌（邊界前後）；同一 `seed` 與 `slot` 結果恆定；期間摸牠冒 ❤️ 並照原規則結算。
5. **TC-AUTO-05（不想理你）：** `tsundere` 為 `0`、`100` 時機率 `0.03`、`0.12`；第 6 點所列不判定的情況皆不發生；`PetCat` 結算不變；長時間模擬中次數不多於撒嬌。
6. **TC-AUTO-06（最愛位置）：** 四種個性對應正確、同分依既有排序；`sun_bather` 白天為窗台；桌面左右各半且同一 `seed` 恆定；到不了時就地臥息。
7. **TC-AUTO-07（回家玩球，僅 Android）：** `curiosity` 為 `0`、`100` 時機率 `0.05`、`0.15`；每日最多 `2` 次，重開 App 後仍計；上鎖、夜間、餓渴、生病、App 在前景，以及生氣、回應玩家、打盹、放下後站立與走路期間不判定、不計次；原因為 `self_toy`、記日記、不發通知，停留後可再出門。
8. **TC-AUTO-08（小怪癖）：** 三種的有無差異、撒嬌機率先加後乘與 Clamp 正確；只有持有者會揭露。
9. **TC-AUTO-09（伸懶腰與理毛）：** 觸發時機、機率、時長、`180,000 ms` 間隔與三種姿勢比例正確；摸牠立即停止；所有花色、體型的頭、尾與身體相接正確。
10. **TC-AUTO-10（優先級與中斷）：** Priority 100／90／80／60／40、拖曳與放下後規則照舊搶佔；中斷後不補做；減少動態時不走動，一般散步也停，首頁與桌面放養一致。
11. **TC-AUTO-11（不變）：** 相同時間與相同玩家操作下，需求、健康、心情、積分、出門機率與 v2.1.43 相同；存檔格式不變，舊存檔可載入；手機與網頁規則一致。
12. **TC-AUTO-12（點外面收合）：** 狀態面板與日記點外面即關閉，且該次點擊不觸發貓、道具或按鈕；點裡面不關閉。

---

# 9. 產品範圍與非目標 (Scope & Non-Goals)

## 9.1 MVP 核心範圍

1. 單隻貓咪領養與 7 層確定性外觀生成、三層性格行為決策、0.25 小時步進與精確交點離線時間差補算、健康救援狀態機、無懲罰 Care Pause 照護暫停模式、防損本機存檔與 Save Migration、Android 全域懸浮窗、iOS App 內養成與狀態 Widget、積分商店與商品營養分析探索。

## 9.2 MVP 明確排除 (Non-Goals，保留介面但延後至 Phase E)

1. 多隻貓咪同時飼養、即時背景常駐耗電服務、伺服器端防作弊結算、好友即時連線與串門子、GPS/LBS 戶外散步與跳蚤系統、自動截圖相簿、LLM 自由對話與付費月卡。

---

# 10. 隱私、權限與錯誤處理降級規範 (Privacy & Fallback)

## 10.1 最小權限與資料隱私規範

1. Android 僅於完成領養後引導授權 `SYSTEM_ALERT_WINDOW`（拒絕授權仍可於 App 內正常遊玩）；計步器與定位權限於 MVP 階段完全不申請。
2. 問卷與統計僅於使用者明確同意下收集不可識別個人的匿名彙總數據，嚴禁販售個別使用者行為軌跡或定位紀錄。

## 10.2 異常降級與 Fallback 策略

1. **遠端設定檔失敗：** 遠端設定載入功能於 Phase D 配合商店與品牌商品目錄導入 Remote Config Provider 後啟用（Phase A ～ C 不實作遠端下載）：
   1. 網路中斷時，使用已驗證的本機快取設定。
   2. 遠端 JSON 下載失敗或 Schema 驗證失敗時，不得將未驗證資料注入 Game Core。
   3. 本機快取不存在或無法通過驗證時，使用內建且已驗證的預設設定檔。
   4. 若無任何可用的有效設定檔，應停止載入依賴該設定的功能並回報明確錯誤，不得以不完整資料繼續執行。
   5. Game Core 不得直接連線或依賴特定遠端服務；設定來源由 Remote Config Provider 管理。
2. **系統時間倒退異常：** 若偵測到裝置時間倒退（`now < lastSimulatedAt`），`TimeEngine` 忽略負時間差（`Δt = 0`）並記錄異常時間事件，**嚴禁覆寫或修改原本的 `lastSimulatedAt`**，待裝置時間恢復正常區間後再行補算，防止時間回撥造成異常暴增補算。
3. **權限撤銷：** 若使用者於系統設定撤銷 Android 懸浮窗權限，App 自動切換為「App 內模式」並保存進度，不產生閃退。撤銷期間貓不會自己出門，家門設定保留（v2.1.37）。

---

# 11. 版本控制與開發工作拆分 (Versioning & Sprint Plan)

## 11.1 獨立版本號管理

1. 系統將 `gameCoreVersion`、`prngAlgorithmVersion`、`geneticsVersion`、`contentVersion` 與 `saveSchemaVersion` 獨立分開管理，確保更新商品目錄或調整數值平衡時，不會破壞既有貓咪外觀或玩家存檔。

## 11.2 Sprint 執行順序

1. **Sprint 0（Phase A 前置 — 治理銜接與 Monorepo 底座）：** 導入拾戰公司制度（Branch/PR、R2/R3 授權、worktree QA、3 行回報）、補 `.gitignore`、安裝本機 `pre-push` hook、建立 pnpm Monorepo + TypeScript strict + Vitest + 自動純淨度檢核腳本與空白可視化看板骨架。
2. **Sprint 1（Phase A - 契約、設定與基因引擎）：** 建立 `packages/contracts`、`packages/config-loader`（Local 模式＋三區塊商品 Schema＋資料驅動內定父母池驗證）、`content/` 靜態設定檔、`PetState` 模型與 `GeneticsEngine`（涵蓋純品種遺傳 `TC-01`/`TC-02` 及個體父母 9 基因座真實毛色與毛長遺傳、一胎 3～5 隻、E1 彩蛋與 R1 防盲抽 `TC-10`），並於 `apps/local-sandbox` 提供「皮克敏式 2D 換色選父母領養一胎 3～5 隻 ＋ 1,000 隻機率分布」可視化驗收（此皮克敏式 2D 換色 UI 僅為 Phase A 開發期可視化驗收工具；正式產品 UI 已依 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) 改為候選貓房／產房，第一版垂直切片先採卡片版）。
3. **Sprint 2（Phase A - 時間、健康救援與經濟存檔）：** 實作 `TimeEngine`（0.25 小時區段步進、精確交點切割、時區注入與時間倒退保護）、健康救援狀態機、`MoodHealthPenalty`、`EconomyEngine`、背包系統與防損 JSON 存檔（通過 `TC-03`、`TC-04`、`TC-07`、`TC-MH-01 ~ TC-MH-12`），並於 `apps/local-sandbox` 提供「時間快轉＋Care Pause＋模擬商店與存檔」可視化驗收。
4. **Sprint 3（Phase A - 行為決策、CLI 與長時模擬驗收）：** 實作 `BehaviorEngine` 三層決策與同級仲裁、`apps/local-cli` 互動操作介面、365 天長時模擬與每日照護負擔驗證（通過 `TC-05`、`TC-06`、`TC-08`、`TC-09`），並於 `apps/local-sandbox` 提供「連戳互動冷卻＋60/365 天趨勢曲線」驗收。
5. **Sprint 4（Phase B - 渲染與垂直切片／Android 懸浮窗 PoC）：** 依 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md) 與 [ADR-007](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) 先完成「選父母 → 生小貓」垂直切片與 Android 實機驗證（含執行期 `CORE-SIM`、42 隻預設父母開放與垂直切片 R1 本機持久化），再推進單隻測試貓與 Android Kotlin 懸浮窗消費同一份 `PetViewModel` 之一致性；不另設 Windows 產品線，iOS SwiftUI Widget 排在最後執行（不阻擋 Phase B 結案）。

# 12. 音訊資產、原創製作與商用授權治理

本章承接 §4.3「肢體語言與圖示回饋」、§5.1「嚴格平台解耦與開發階段規範」及 §5.4「AI 協作與工程管理規範」。§12.6 與 §12.7 的未驗證資產確認及授權放行規則適用全專案各類資產。其餘各節適用音訊。個案證據、版本快照及查核結論見 [Issue #423](https://github.com/blissjoy/shinuan/issues/423)，實際資產依版本化清冊追溯。

## 12.1 聲音設計與使用情境

貓家配樂以輕快、柔和、可久聽為目標，日間保持明亮節奏，夜間降低密度。避免重低音、鼓聲及壓過互動回饋的編曲。配樂與音效可分別靜音。日夜配樂沿用 §8.D 窗外日夜判定，與貓是否睡醒無關。貓家在前景時，配樂依設定、播放解鎖及音訊焦點決定，其他音樂播放時讓位。貓在外面不改變前景播放條件。切換貓門的聲音只回饋玩家操作，不計為遊戲互動，也不喚醒貓。App 退至背景時停止貓家音效並暫停配樂。桌面放養的懸浮窗不播配樂，只有玩家直接操作懸浮窗時才可觸發短音效，這項限制不代表已串接該事件。鎖屏或失去音訊焦點時所有播放均暫停，並尊重系統音量與靜音。播放屬呈現層，不得影響 Game Core、遊戲時間、存檔或亂數消耗順序。

## 12.2 類別與事件

配樂包含日間與夜間。道具音效回饋玩家操作，不代表貓已接受邀玩、進食或喝水。道具回饋包含倒飼料、倒水、拋球、逗貓棒及貓門。情緒候選包含開心撒嬌、舒服呼嚕、委屈抗議、生氣、期待食物、想玩、剛睡醒與疑惑。候選音檔不代表已實作觸發事件或獲准發布。後續新增事件須記載對應動作、觸發條件、循環及同時播放限制，避免待機時自動打擾使用者。

## 12.3 原創與可重製性

逐檔記錄製作日期、製作者與分工、工具及版本、合成程式、事件參數、取樣設定、種子或固定序列、轉檔指令及輸入來源。程式合成須保留完整腳本、執行順序及乾淨目錄重建方法。使用 AI 時區分人工指示、模型產出、人工修改及最終音訊的產生方式。只有可對應該次呼叫的逐字原文可標 verbatim。無音訊模型呼叫時標示不適用與原因，另存創作指示紀錄。

## 12.4 命名、變體與修訂

播放端以 event 選取聲音，以 id 識別變體。候選檔名採 `<event>__v<變體>__r<修訂>.<副檔名>`，例如 `sfx_cat_happy_meow__v01__r001.wav`。替換同一變體時保留 id 並遞增修訂，新增輪播聲時遞增變體，新動作另立事件。每次變更保留前版與回退依據，禁止沿用舊雜湊、舊核准或他人素材的授權。

## 12.5 商用來源及權利

優先自製。自錄須確認錄製者、素材權利與背景第三方聲音。外部實錄依核准範圍採具可核對 CC0 1.0 證據的素材，保存來源頁、作者、授權版本及原始與加工檔雜湊。不得將限非商用、來源不明、禁止嵌入散布或權利鏈未釐清的音訊投入商用。採 AI 或外部工具時查核實際方案、適用契約及第三方限制，區分離線工具與隨 App 散布的軟體。能商用不等於享有獨占著作權，亦不排除實質近似爭議。保留人工創意證據，遇具體疑義先停止相關發布並交 PO。

## 12.6 證據與逐項 PO 確認（全資產）

1. 盤點所有登錄集合。凡 `license.status` 未達 `verified`，含 `provisional`、`unknown`、缺漏或無法判定者，均須列入 PO 確認清單。未登錄檔亦須列管。每項列出資產 ID、版本、檔名、成品 SHA-256、來源、相依母件、已有證據與缺口。不得只列數量、以抽樣取代逐項確認，或默認未回覆為同意。
2. 逐項向 PO 確認補證、待補件、替換或排除發布。記錄 PO 身分、日期、決定、適用版本及證據位置。相同證據可引用多次，但每筆須能追溯到 PO 明確確認的範圍。缺件維持待確認，禁止整批自動升級。
3. AI 來源逐項核實條款版本、帳戶方案、生成日期與創作指示紀錄。區分實際使用者、契約客戶及上架主體。不同主體須補權利依據。第三方、委製、人工或程序衍生資產依來源核對授權原件、契約、母件權利與加工鏈。無法分類時保留實情並升級處理。
4. 依現行登錄規格可採 PO 具名事後聲明時，標示 `after-the-fact-statement`、`statedBy=PO` 及真實聲明日期。聲明不得取代另有強制要求的第三方授權原件。公開紀錄僅放去識別化摘要及安全定位，帳單、私人帳戶與契約原件留在受控證據區。

## 12.7 授權狀態及發布門檻（全資產）

| 狀態 | 處理方式 |
| --- | --- |
| unknown、缺漏或無法判定 | 隔離並查明來源，不得正式發布。 |
| provisional | 在已有權利容許範圍內供內部開發與測試，禁止正式發布。 |
| verified | 授權證據已通過查核，仍須符合相依素材、QA、PO 核准與發布規則。 |

PO 確認、入庫、合併、測試通過或文件定版均不自動變更授權狀態。補證後須另經清冊變更與驗證，逐筆比對輸出雜湊。發布前核對實際打包及間接引用資產，未達 verified 者須阻擋或證明已排除。保留參考、測試、歷史資產的盤點紀錄，不把它們誤算為已發布資產。

## 12.8 清冊與音訊驗證

`assets/audio/manifest.json` 記錄識別碼（id）、事件（event）、變體（variant）、修訂（revision）、檔名、聲道、取樣率、取樣數、循環、雜湊及授權狀態。`assets/registry/audio.registry.json` 記錄來源、製作過程、授權證據、核准及歷史。兩冊及實檔須一致。保存 WAV 母檔及實際播放檔，比對重建雜湊、解碼長度與聲道。壓縮後若有掉樣、破音或循環接縫，改用保留原聲的版本或調整編碼再驗。

## 12.9 音質踩雷與驗收

單檔峰值正常仍可能刺耳。單聽起音、尾音，再測混播、快速連點及音量切換。多種動作若有相似沙聲，逐層檢查共用噪聲。貓聲若悶或像犬吠，核對起音、母音共鳴、滑音與斷句。重新正規化後再確認音量差異。配樂至少連播三輪，實測日夜切換、靜音、退背景、放養及恢復。Android 與 Web 各記錄裝置、瀏覽器或系統、試聽版本與結果。未實聽須明示，不得單憑數值宣稱通過。

## 12.10 維護及爭議處理

音訊新增、改版、換來源、權利人或發行主體變動、適用條款異動及收到權利主張時，重新核對受影響版本、相依資產和既有授權的效力。暫停有疑義的使用，保留原始證據與決定，向 PO 列出補證、替換、排除或回退選項。不得逕以最新網頁條款覆蓋製作當時的契約紀錄。
