---
name: dispatch-self-check-against-reality
description: 派工包／QA 派工單送出前，須逐條對照實際檔案與執行環境自查；預期值須有規格或程式依據
metadata:
  type: feedback
---

2026-12-07，PO 指出 Manager 撰寫的 P3 QA 派工單與 #163 派工包「矛盾很多」。實際發生的 4 個矛盾：

1. QA 隔離等級填 `OS 沙盒`，但 Copilot 終端機沙盒是關閉的（`chat.agent.sandbox.enabled: off`），R1 因此停止。
2. QA 探針方向寫了規格沒有的預期值（`INVALID_SCENARIO`、樣本數 `days*24`），造成假 FAIL 與假的待裁決項目。
3. AC-6 要求 `git diff --check` 無輸出，同時又要求維持原換行；但 `rive-build.mjs` 原本就是 CRLF，兩者不可能同時成立。
4. AC-4 要求測試不得呼叫真 CLI，卻指定測試寫進一個 `beforeAll` 會呼叫真 CLI 的檔案。

**Why:** 撰寫時只根據範本和一般假設，沒有實際打開檔案、查設定。每個矛盾都要多跑一輪審查或 QA，浪費 PO 的時間與外部審查額度。

**How to apply:** 派工包與 QA 派工單送出前，逐條自查：
- 每項限制都要對照實際狀態：換行用 `git ls-files --eol`；測試檔看 `beforeAll`／fixture 結構；執行環境看 VS Code 設定與執行者能力。
- 預期值只能引用規格或程式的出處（檔案:行號）。沒有依據時，寫成「記錄實際行為，未定義時標待 PO 裁決」，不得自訂預期值。
- AC 之間互相交叉檢查有無衝突。
- 送出前派 `reviewer` 子代理（sonnet）專審派工包的內部矛盾與可執行性。
- PO 已於 2026-12-07 核准為正式規則 **G-7**，記錄在 `SHINUAN-STRATEGY-01\po-decisions.md`。

相關：[[dispatch-quality-rules-g1-g3]]、[[qa-isolation-level-g6]]
