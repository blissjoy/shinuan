---
name: env-change-rerun-all-visual
description: 實機測試環境（方向／裝置／解析度）一變，所有看截圖的驗收項目都要重跑；判定區不得寫死像素
metadata:
  type: feedback
---

PR #180（#170）R4 起 S21 由橫向改直向，修正派工只重跑 C4；C1／C6 判定區是照橫向 2400x1080 寫死的像素座標，直向時整個落在畫面外、程式默默算 0，QA R2 才抓到（多跑一輪）。

**Why:** 改環境只重測出事項目，其他依賴畫面座標的項目靜默失效；PO 2026-12-09 D8 定為規則。

**How to apply:**
- 已寫成固定區塊 `ENV-RERUN v1`（Dropbox `templates\FIXED-BLOCKS.md`），放在開發、Code Review、QA 主／第二部分範本 SIGN 之後。
- 寫修正派工單時，若前一輪環境有變，明列所有畫面驗收項目重跑。
- 環境決定（如鎖直向）要寫進 `po-decisions.md`，不能只寫在派工單裡。
- 拾暖貓房目前只做直向，橫向列未來；放養模式需另定轉向規則（待列 PRD 待辦）。

相關：[[dispatch-self-check-against-reality]]、[[dispatch-fixed-blocks]]
