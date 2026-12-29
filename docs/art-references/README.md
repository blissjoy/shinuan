# 產圖參考圖集中目錄（`docs/art-references/`）

本目錄存放 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md` 各產圖提示詞所參考上傳的原始參考圖，刻意與正式遊戲成品目錄 `assets/` 分離，以便重現產圖流程、維持風格與結構一致性，同時避免與正式上架資產混淆。

## 參考圖清冊

| 檔名 | 參考代號／角色 | 主要用途 | 對應提示詞章節（`PHASE-B-ART-PROMPTS-CATALOG.md`） |
| --- | --- | --- | --- |
| `01_adoption_select_parents_v2.png` | 配對中控台方案 B v2 基準 | 鎖定「拾起你我緣分」5 格花色預覽（3 實框柔霧＋2 虛線問號）與繪本風格版面 | `SPEC-ADOPT-01` §四、§5.5（#231） |
| `05_father_room_v1.png` | 爸爸貓房構圖基準 | 鎖定爸爸貓房／媽媽貓房娃娃屋透視與家具配置 | §2（#215）、§5.4（#127） |
| `06_litter_room_v1.png` | 育兒房構圖基準 | 鎖定育兒房透視、家具位置與安全空間配置 | §2（#215）、§5.3（#127） |
| `4A.png` | 畫風基準（PO 選定） | 鎖定色鉛筆／乾粉彩繪本手繪筆觸與午後暖光氛圍 | §2（#215）、§5.3（#127）、§5.4（#127） |
| `mom_exotic_cream.jpg` | `Ref A`（筆觸／線稿基準） | 暖深棕 `#3A281E` 手繪色鉛筆／乾粉彩繪本筆觸 | §4（#165）、§5.1–§5.4（#127）、§6（#87） |
| `ANCHOR_01_master_grayscale_cat.jpg` | `Ref B`（比例／灰階總基準） | 異國短毛貓身體比例與灰階基準（正式成品版另有 `assets/cats/exotic_flat_face/ANCHOR_01_master_grayscale_cat.png`） | §4（#165）、§6（#87） |
| `shinuan_cat_core_idle_f000.png` | `Ref C`（貓形錨點） | 實際 Rive 貓體型與五官（大圓眼、`ω` 嘴、短截尾） | §5.1–§5.4（#127） |
| `preview_01_cream.png` | `Ref D`（配色錨點） | 奶油毛色、粉紅耳窩與鼻頭、琥珀虹膜實際色調 | §5.1–§5.4（#127） |

## App 圖示來源（歐巴，Issue #395）

`assets/registry/` 的 JSON 清冊依 PO 裁定 `SHINUAN-ART-01` D12 不收 App 啟動圖示，因此來源登記在本節。適用於 `apps/android-vertical-slice`；`apps/android-rive-spike` 的圖示未更換。

| 項目 | 內容 |
| --- | --- |
| 原圖 | `art-assets/batches/app-icon-oba/oba-sticker-2.png`（Dropbox 交接區，1024×1024，未入庫） |
| 原圖 SHA-256 | `a0a9922343b3e16ec58c911ae7f9c441289c8c6245ff6ec5bdb10e6d442d7bfe` |
| 來源 | AI 產圖；PO 付費製作的 LINE 貼圖（PO 口述，2026-12-27，D-395-09、D-395-10） |
| 產圖工具、模型、Prompt | `unknown`：PO 未提供 |
| 授權狀態 | `unknown`：尚無授權文件，**未核實**；上架前須補證據 |
| 加工 | 裁切 (60, 74)–(960, 974)、保留透明底、Lanczos 縮放；方形與圓形圖示同圖（2026-12-29）；Android 8 以上另加天空藍底色（D-UP-16，取代 D-UP-07 的透明底做法） |

| 輸出檔 | 尺寸 | SHA-256 |
| --- | --- | --- |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-mdpi/ic_launcher.png` | 48×48 | `ef6674ad466b0ffbcd6b4fc3cd18c3da8786bcd15f3b2b5202ce7e09f99e2ad0` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png` | 48×48 | `ef6674ad466b0ffbcd6b4fc3cd18c3da8786bcd15f3b2b5202ce7e09f99e2ad0` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-hdpi/ic_launcher.png` | 72×72 | `9ccbdb7fd69e356672726ed23a0b39441db0997597891c7bcecab8364a7289e9` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png` | 72×72 | `9ccbdb7fd69e356672726ed23a0b39441db0997597891c7bcecab8364a7289e9` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png` | 96×96 | `d4089101e7839abb7f8fd3e2133a2915b46a211ece825f2fdb0bcf8fa7ea344a` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png` | 96×96 | `d4089101e7839abb7f8fd3e2133a2915b46a211ece825f2fdb0bcf8fa7ea344a` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png` | 144×144 | `cb696d58186c6523dcbf39e3699d2f188091121b30e2ee901792c155aa979cef` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png` | 144×144 | `cb696d58186c6523dcbf39e3699d2f188091121b30e2ee901792c155aa979cef` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png` | 192×192 | `a47eaf60dfe9968b219f636d9b26e3db5d9043ddc9f418495f9e02c2ae379f41` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png` | 192×192 | `a47eaf60dfe9968b219f636d9b26e3db5d9043ddc9f418495f9e02c2ae379f41` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxxhdpi/ic_oba.png`（資產用途：Android 8 以上的自適應圖示前景與通知小圖示，檔案本身為透明底；自適應圖示底色另由背景層設定為 #B9D3EA，不在此檔內，D-UP-16） | 264×264 | `c2662d8b67d27a48f638a217af97237889c9351c9df8091ffd1f4ba0b34a8e80` |
