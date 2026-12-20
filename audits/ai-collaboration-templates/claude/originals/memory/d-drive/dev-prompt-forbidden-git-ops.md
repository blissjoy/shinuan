---
name: dev-prompt-forbidden-git-ops
description: 派 developer 子代理時，派工指令必須明列禁止的 Git 還原指令與換行格式規則
metadata:
  type: feedback
---

派工給 `developer` 子代理時，`prompt-claude-dev.md` 的禁區段落必須明列：
- 禁止的 Git 操作：`git checkout -- <path>`、`git restore`、`git stash`、`git clean`、`git mv`、`git rm`、`git reset`、`git rebase`。
- 撤銷自己的修改時，改用編輯工具恢復原狀，再以 `git diff` 確認。
- 不得批次轉換換行格式。

範本：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-SPIKE-RIVE-WEB\prompt-claude-dev.md` 第 5 點。

**Why:**
- 2026-12-04，#121 子代理在修正 B-01／B-02 時，自行用 `git checkout` 還原它誤改換行的檔案。
- 這違反 `AGENTS.md` §1.1 第 5 條。當次 worktree 沒有受保護目錄，所以無實際影響。
- PO 因此要求更新兩份派工指令範本。

**How to apply:**
- 撰寫新任務的派工指令時，複製上述段落。
- 驗收子代理回報時，若看到它使用了這類指令，必須向 PO 報告，並記入交付摘要。

相關：[[summary-must-state-spec-design-changes]]
