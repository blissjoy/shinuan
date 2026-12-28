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
| 加工 | 裁切 (105, 0)–(905, 800)、透明處鋪白底、Lanczos 縮放、套圓角方形或圓形遮罩 |

| 輸出檔 | 尺寸 | SHA-256 |
| --- | --- | --- |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-mdpi/ic_launcher.png` | 48×48 | `6ff0dbe0c60b98c79bbb37f726dee86963cd3f7dec66f1f44779e990ba53e523` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png` | 48×48 | `45125636ea33eb717f504a2152f28089c5cb887e6b8f1fcb2b7fd4de65ebc10d` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-hdpi/ic_launcher.png` | 72×72 | `ba086db8529f71821bfd494b2e5df56b2da5682bb09cec856743f3fc6b638d5a` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png` | 72×72 | `29da95b90da27d9af42adfe90048f0840255597d7f1b9b9152b24846ec46400e` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png` | 96×96 | `2ed7512b71722fb33beee1e171295ec5c7938abfaaac803b1f32a63481b79b1e` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png` | 96×96 | `0245b0bf2ad7be3a60c7bac0ede8ef7f5fc30ae1c5f8ea07acbeb06f6e425868` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png` | 144×144 | `9cbda2ef6be74ae3542d69ef3582daed25c6ba8c6faf0d0f03cebeb1328b3ec9` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png` | 144×144 | `7af871222b450009993adfa255efdd9726c9643e02068fda5c33d92b4cb4528d` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png` | 192×192 | `dcb55e34d87cc0698990024e2be392427c090b6d750afe1f003ad5ae6d762ed9` |
| `apps/android-vertical-slice/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png` | 192×192 | `b0deae145a5c986f8c0171707087c6b86a911c405e80bab2282a552b9fd7b879` |
