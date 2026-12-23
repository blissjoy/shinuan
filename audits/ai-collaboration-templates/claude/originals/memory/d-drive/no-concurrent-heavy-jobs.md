---
name: no-concurrent-heavy-jobs
description: QA 的 E2E／效能測試期間，不得同時派建置或跑全量測試；重負載工作須排序執行
metadata:
  type: feedback
---

2026-12-05，Copilot 對 PR #131 執行 QA R2 的 E2E 期間，Manager 同時派 #122 B1 子代理做 Gradle 建置（約 10 分鐘），又重跑全量 vitest 兩次。結果：
- #122 的 TC-B1-04 效能測試失敗（中位數 42 ms，門檻 < 20 ms）。
- 可能污染 QA R2 的 AC-5 效能數據與 AC-3 的時序。

**Why:** E2E、效能測試、Gradle 建置都很吃 CPU。互相重疊會讓測試假性失敗，也會讓效能 baseline 失真，而效能 baseline 是驗收證據。

**How to apply:**
- 派出 QA，或得知 QA 正在執行時，不得同時進行 Gradle 建置、全量測試、E2E。只能做文件、審查、規劃這類輕量工作。
- 不確定時，先查有沒有 `playwright`、`chrome-headless-shell`、`java` 程序在跑。
- 若重疊已經發生，必須在交付摘要與 QA 結果判讀中如實揭露。

相關：[[dev-prompt-forbidden-git-ops]]
