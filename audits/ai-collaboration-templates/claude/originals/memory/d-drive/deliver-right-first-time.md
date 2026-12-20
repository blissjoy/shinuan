---
name: deliver-right-first-time
description: PO 2026-12-13 批評 #212 PR-3 一退再退浪費額度；送審前須逐條對 AC 自核、一次修完同類問題
metadata:
  type: feedback
---

PO 2026-12-13 原話：「這個工作也做的太糟了吧，一退再退，連小問題都不能一次修好，浪費額度！」（#212 PR-3：預審 R1 退 4 Blocking、R2 又退 1 項前輪漏列；另有 1231f4b 腳本修錯致 AC-11 9/9 FAIL）

**Why:** 每一輪退件都要重派子代理、重寫交付文件、重跑預審，額度成倍消耗。根因：交付摘要由子代理照開發報告彙整，AC 判定沒逐條對照 Head 上的實際測試／README，就寫 VERIFIED；預審只看「這輪改了什麼」，沒對派工包全部 AC 逐條掃；Manager 修腳本沒先自跑驗證就 commit。

**How to apply:**
- 建 PR 前（不是建 PR 後）就跑 reviewer 預審，且派工要求「逐條對照派工包全部 AC 與每項交付要求（含 README 條款），一次列完」。
- 交付摘要每個 VERIFIED 必須附 Head 上的測試檔:行號或實測證據；沒有就寫 PARTIALLY／UNVERIFIED，不得由子代理憑開發報告判定。
- 退件修正時，同一根因的同類問題要全檔掃一遍一起修（例如 README 一句不符 → 兩份 README 全文逐句核對）。
- Manager 自己改的程式／腳本，commit 前先實跑一次。
- 相關：[[dispatch-quality-rules-g1-g3]]、[[dispatch-self-check-against-reality]]

**追加（同日 PO 原話）：**「Non-blocking 只記錄、不再另外修一輪 << 這種想法不就是逃避現實嗎？實際上就是品質不好，沒做好啊！你根本問題也沒解」
- 不得把「只記錄 Non-blocking」當成收尾手段；審查發現的問題（含 Non-blocking）一律在同一輪全部修好，除非 PO 明確裁定不修。Codex 判讀規則本來就要 Blocking 0 且 Non-blocking 0 才算通過。
- 根本問題是交付品質，不是審查流程：送審前 Manager 要親自（或派一個子代理）逐條對照派工包全部 AC 與交付要求做完整自審，把找到的問題一次修完，才進預審；不能靠一輪輪預審來找問題。
- PO 同日補充：「光是這個 pr 就花了 一週的5%以上」。單一 PR 的額度已是 PO 在意的指標；多輪預審、重派子代理、整份文件重寫是主要消耗，收尾階段要用最少的輪次。
