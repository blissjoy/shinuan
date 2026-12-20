# Codex 派工與用量盤點

2026-12-20 22:34 台北時間 · Codex／PowerShell · PARTIALLY VERIFIED

依 [#297 補充單](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7888500385) 盤點。公開來源鎖定 2b506c5701331b765c4c49ef9de3ef5281261f66，Master PRD v2.1.33。角色與事件證據見[前次報告 §8](../../ai-collaboration-asis/ASIS-04-codex.md)。本次未重跑案例、未修改正式範本。

## 三個案例，七輪外審

CLI 共記錄 469,840 tokens，首輪 209,139，複審 260,701。#290 一輪通過外審，不能推論開發或 QA 全程無返工。#286 第二輪誤讀否定條件，第三輪同版通過。#293 由 Claude 交接 Gemini 補件，後兩輪合計 133,963，程式版本未變。這些數字含整輪工作，無法全部歸因於重複派工。

| PR及審查原文 | 派工檔 | 字元 | 行 | 估算token | 固定段同文字符 | CLI實測token |
|---|---|---|---|---|---|---|
| [290 R1](https://github.com/blissjoy/shinuan/pull/290#issuecomment-7841906056) | prompt-code-review-r1.md | 7486 | 115 | 4238 | 3223 | 42,655 |
| [286 R1](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837700404) | prompt-code-review-R1.md | 8940 | 113 | 4946 | 3223 | 92,979 |
| [286 R2](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837786675) | prompt-code-review-R2.md | 7599 | 110 | 4239 | 3223 | 65,551 |
| [286 R3](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837849136) | prompt-code-review-R3.md | 7885 | 109 | 4357 | 3223 | 61,187 |
| [293 R1](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843128608) | prompt-code-review-r1.md | 7184 | 113 | 4196 | 3223 | 73,505 |
| [293 R2](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843328853) | prompt-code-review-r2.md | 7416 | 111 | 4332 | 3223 | 61,477 |
| [293 R3](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843528593) | prompt-code-review-r3.md | 7127 | 110 | 4235 | 3223 | 72,486 |

七份共 53,637 字元，其中 22,561 字元與目前固定區塊逐行相同。每輪預計至少讀一次，七份日誌皆有指向該檔的 Get-Content 指令，另有對應結果與留言。完整讀取次數 UNKNOWN。指令、回顯和引用可能重複出現。固定文字重複率不代表節省比例。

## 公開原文與載入機制

下列連結為原始位元組副本，附加 .txt 防止被當成現行角色指令。來源為同版庫內相對路徑，維護責任歸專案，個別維護者 UNKNOWN。最後一欄計算與表內其他檔相同的行所占字元。

| 來源與原文 | 使用者 | 時機 | 字元 | 行 | 估算token | 同文字元 |
|---|---|---|---|---|---|---|
| [AGENTS.md](originals/AGENTS.md.txt) | 全角色 | 開工必讀 | 6383 | 123 | 3747 | 45 |
| [CLAUDE.md](originals/CLAUDE.md.txt) | Claude Manager | 角色啟動 | 3449 | 75 | 2099 | 32 |
| [.github/copilot-instructions.md](originals/.github/copilot-instructions.md.txt) | Copilot | 專案指令 | 2007 | 41 | 1139 | 0 |
| [scripts/pre-push-guard.mjs](originals/scripts/pre-push-guard.mjs.txt) | Git | 推送前守門 | 2123 | 71 | 854 | 182 |
| [scripts/check-shinuan-integrity.mjs](originals/scripts/check-shinuan-integrity.mjs.txt) | Dev | PR 前強制檢查 | 21961 | 522 | 8211 | 182 |
| [.claude/agents/architect.md](originals/.claude/agents/architect.md.txt) | Claude architect | 受派時適用 | 1349 | 42 | 835 | 85 |
| [.claude/agents/developer.md](originals/.claude/agents/developer.md.txt) | Claude developer | 受派時適用 | 1839 | 55 | 1190 | 123 |
| [.claude/agents/qa.md](originals/.claude/agents/qa.md.txt) | Claude qa | 受派時適用 | 1656 | 55 | 1088 | 177 |
| [.claude/agents/reviewer.md](originals/.claude/agents/reviewer.md.txt) | Claude reviewer | 受派時適用 | 1690 | 51 | 1092 | 135 |

全數確認存在。Codex 本次收到專案 AGENTS 指引，開工預計一次，平台自動注入與人工讀取次數無法拆分。其他角色檔在本次僅作盤點，Codex 外審預計不載入，其他工具實際載入次數 UNKNOWN。角色檔存在不能證明子代理啟動。共用 Git 目錄可見 pre-push 入口呼叫守門腳本，每次正常推送預計一次。完整性檢查在送 PR 前至少一次。歷史七輪兩者的執行次數 UNKNOWN。跨工作階段可查任務決策與報告，未證實平台自動記憶或重播。

## 判讀與限制

每檔以 UTF-8 解碼，排除 BOM、保留換行計字元，行數用 splitlines。估算為 UTF-8 位元組除三向上取整，僅供比較。相同行去除首尾空白後至少 12 字元才計，保留來源行長度，不含換行。CLI 實測取各輪日誌末次 tokens used。初始指令、派工、規格、程式、工具輸出、歷史、子代理、快取及實扣額度分項均 UNKNOWN。無法將今日新增的簡短回報規則回推為 12 月 18 日已執行。

專案預設角色與個案改派並存，#283 由裁定解釋。手冊驗證標記和個案執行證據範圍不同。固定段一致性、署名、版本、路徑及 SHA 可機械核對，分工裁定、規格解讀及視覺品質仍須獨立判斷。沒有證據顯示審查或 QA 已被 Hook 取代。

私有角色手冊、派工原文、固定段與各輪交接不放公開庫。Manager 實際傳入子代理的內容與服務自動載入紀錄若無可驗證副本均為 UNKNOWN，不能用範本代填。公開審查原文以各輪連結提供，私有附件交付狀態另報 PO。
