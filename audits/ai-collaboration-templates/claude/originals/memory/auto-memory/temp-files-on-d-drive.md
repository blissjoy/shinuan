---
name: temp-files-on-d-drive
description: "All temp/intermediate files must go to D:\\temp_claude, never the C: scratchpad, even tiny ones"
metadata:
  node_type: memory
  type: feedback
  originSessionId: f7f441e6-ed37-4c0d-80ff-57465538326c
  modified: 2026-11-21T06:37:02.060Z
---

All temporary files written during work (hash baselines, drafts, diffs, staging copies) go under `D:\temp_claude` (for shinuan BRIDGE work: `D:\temp_claude\shinuan-bridge-003\`), never the session scratchpad on C:, regardless of size.

**Why:** User wants to avoid using C: drive space; they had stated this before and caught me using the C: scratchpad on 2026-11-21.

**How to apply:** Ignore the system-provided C: scratchpad path; stage files in D:\temp_claude, then `test -e` + `cp -n` into Dropbox when authorized. Related: [[chatgpt-review-handoff-md]].
