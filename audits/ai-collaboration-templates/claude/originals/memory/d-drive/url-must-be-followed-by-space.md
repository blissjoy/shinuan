---
name: url-must-be-followed-by-space
description: 回覆中的 URL 後面必須接空格或換行，不得直接接全形標點或中文字
metadata:
  type: feedback
---

回覆中貼出 URL（如 PR 連結）時，URL 後面必須緊接半形空格或換行，或用 Markdown `[文字](url)` 包起來；嚴禁直接接全形逗號「，」、句號或中文字。

**Why:** 2026-12-04 SHINUAN-B3-01a 回報寫成 `https://github.com/.../pull/119，Head ...`，全形逗號被併入連結，URL 失效；PO 明確指示「不要再犯這個錯」。

**How to apply:** 每次 3 行回報或任何含連結的輸出，寫成 `PR：https://.../pull/119 ／ Head ...`（URL 後留空格）或把 URL 獨立放在行尾。
