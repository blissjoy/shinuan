# jf open 粉圓 v2.1 — 來源紀錄（U-8；SHINUAN-VS-WEB-01，Issue #124）

| 項目 | 內容 |
| --- | --- |
| 字型 | jf open 粉圓（jf open huninn）2.1，SIL Open Font License 1.1 |
| 官方 Release | `https://github.com/justfont/open-huninn-font/releases/tag/v2.1`（Release 名稱 `2.1`，標籤 `v2.1`，發布 2024-09-19） |
| 字型檔下載網址 | `https://github.com/justfont/open-huninn-font/releases/download/v2.1/jf-openhuninn-2.1.ttf`（該 Release 唯一資產） |
| LICENSE 下載網址 | `https://raw.githubusercontent.com/justfont/open-huninn-font/v2.1/LICENSE`（v2.1 標籤之 Repo 原始檔；Release 資產本身不含 LICENSE，故取同一標籤之官方全文） |
| 下載日期 | 2026-12-08 |
| `jf-openhuninn-2.1.ttf` SHA-256 | `9d5bf4932d31fe94c18cd8cfddc98bc1b14ce10f4e354c682179db290a99c825`（4,911,464 位元組） |
| `LICENSE` SHA-256 | `5df6de36ba2fe26119ac161edbed97c62a9da3c1493f6930b9d9af7f5c93004b`（4,860 位元組；Git blob `7058b6acd1dd73013e2301a5a32fe51fd732f4fb`，與 GitHub API 回報之 v2.1 標籤檔案一致） |

- 兩檔皆為官方原檔：未修改、未子集化、未轉檔（LICENSE 原文含行尾空白，依原樣保留）。
- 字重：官方只提供單一字重（OS/2 `usWeightClass` 400，name table 子族名 `Regular`）；介面粗體由瀏覽器自動合成（PO D2 第 4 點接受）。
- 載入方式：`apps/web-vertical-slice/src/styles/fonts.css` 以 `@font-face`（`font-family: "jf-openhuninn"`、`font-display: swap`）載入；字型堆疊依 U-8 原文 `"jf-openhuninn", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`（數值正本在 `content/ui/ui-tokens.v1.json`）。
- 授權重點（LICENSE 全文為準）：可商用、可嵌入；不得單獨販售字型；修改版不得使用保留字型名稱「open huninn」「huninn」；隨 App 散布須附 LICENSE 全文。
