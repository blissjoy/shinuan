---
name: sign-time-from-clock
description: 署名行的時間每次都要先查系統時鐘，不得估算
metadata:
  type: feedback
---

署名行（SIGN v3）的 HH:mm 每次寫之前都要先查系統時鐘：`powershell.exe -NoProfile -Command "Get-Date -Format 'HH:mm'"`。Git Bash 的 `TZ=Asia/Taipei date` 在 Windows 上會回傳 UTC，不能用。

**Why:** 2026-12-11 #200（PR #206）中，Manager 以估算時間署名，6 處寫成 18:xx，實際是 17:2x～17:3x。Manager 還依據錯誤的時間，指稱 Codex 署名時間錯誤（Codex 的 17:28 其實正確），寫進 PO 裁定 D5，只好事後發 PR 更正留言；連更正留言本身的時間也估錯一次。

**How to apply:** 產生任何署名行（報告、PR 內文、留言、po-decisions、派工單）之前先查一次時鐘。判斷別人的署名時間對不對時，以 GitHub `created_at` 或腳本日誌為準，不用自己的印象。相關：[[sign-issues-and-pr-bodies]]
