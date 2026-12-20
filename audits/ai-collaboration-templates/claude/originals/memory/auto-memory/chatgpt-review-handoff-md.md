---
name: chatgpt-review-handoff-md
description: "Anything handed to ChatGPT for review must be a .md file, and the submitted filenames listed at the end of the reply"
metadata:
  node_type: memory
  type: feedback
  originSessionId: f7f441e6-ed37-4c0d-80ff-57465538326c
  modified: 2026-11-21T06:37:05.766Z
---

When preparing material for ChatGPT review (shinuan BRIDGE workflow), always produce it as a Markdown (.md) file in the Dropbox BRIDGE inbox, and end the chat reply with an explicit list of the submitted filenames.

**Why:** PO relays files to ChatGPT manually and needs to know exactly which files to hand over (asked "要給 chatGPT 的 review 文件在哪" when it was only in chat).

**How to apply:** Write a self-contained review-request .md (context, files to review with SHA-256, specific questions, expected output format); stage in D:\temp_claude ([[temp-files-on-d-drive]]), then `test -e` + `cp -n` into Dropbox; final line of reply lists the filenames.
