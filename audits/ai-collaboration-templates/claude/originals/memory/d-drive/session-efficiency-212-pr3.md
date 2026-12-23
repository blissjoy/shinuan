---
name: session-efficiency-212-pr3
description: #212 PR-3 session 效率檢討（PO 2026-12-13：耗一週額度 5% 以上，Codex 67 秒審完）；收尾流程與子代理使用的具體改法
metadata:
  type: feedback
---

PO 2026-12-13 原話：「所以說 這個工作不難、甚至簡單，codex 只用 67秒 就審完你做了一下午的東西？請檢討！ 這個 session 效率過差了」

**Why（浪費來源，依耗量排序）：**
1. 交接文件反覆整份重寫：Head 變了 4 次（d2cf001→29aaf30→de7a13b→049dd4d→a58d9d3），每次派子代理重寫交付摘要／PR 內文／兩份派工單（每次 15～20 萬 token）。交付摘要膨脹到 350 行，比程式審查本身還重。
2. 預審跑 3 輪（2 輪 opus），而且是「建 PR 後」才預審；問題本可在開發交回時一次抓到。
3. 為小事派子代理：彙整待裁定（7 萬）、README 小修、文件同步——Manager 自己用 sed／python 幾分鐘就能做（最後一次 Manager 親自改文件只花一次工具呼叫）。
4. 段 C 失誤連鎖：Manager 未驗證就 commit 腳本修正（AC-11 9/9 FAIL）、子代理 adb reboot 斷線、效能拆解。
5. 對 PO 拆成很多小授權問題（D27～D31 五次），每次都卡一輪。

**How to apply：**
- 開發交回時 Manager 先逐條對 AC 核對並一次修完，再建 PR；預審最多一輪，用 sonnet。
- 交付摘要精簡：AC 表＋D 表＋異動清單＋待 PO 裁定，其餘指向證據檔；Head 變動時只用 sed 更新 SHA 與新增行，不重寫。
- 小型文件／字串修改、行號更新、SHA 替換一律 Manager 直接做，不派子代理。
- 需要 PO 授權時，把可預見的同類項目一次列齊問一次（例如「README 與所有同類註解」），不要一項一項問。
- 送 Codex 的審查深度要與交接文件的份量相稱：程式碼 PR 重點在程式，文件只需足以核對。
- 相關：[[deliver-right-first-time]]、[[subagent-cost-fresh-for-small-fixes]]、[[minimize-tool-output-context]]
