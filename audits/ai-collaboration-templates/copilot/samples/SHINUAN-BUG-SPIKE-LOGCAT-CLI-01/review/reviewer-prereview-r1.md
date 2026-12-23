# 內部預審 r1｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（Issue #155）

- 審查者：`reviewer` 子代理（Sonnet 5.5），唯讀；由 Manager 原文代存（MOS3-05）
- 審查對象：工作樹（commit 前），基準 `0bbce3a`
- **判定：APPROVED（pre-QA）｜Blocking 0、Major 0、Minor 0，資訊 2**

## 核對
- D-07：`parseSpikeLogLine()` 以「物件、非 null、非陣列」判斷，否則 `{ unparsed: payload }`；合法物件、無 payload（`{}`）、非法 JSON 行為不變；`onLine()` 仍先保留 raw。
- D-08：`argValue(name, argv = process.argv)`；找不到 → `undefined`；缺值或下一個 token 以 `--` 開頭 → 拋 `--<name> 缺少值`。呼叫端（`serial()`、`spike-c.ts` 的 out／soak-ms／fps-ms／only／web-evidence）未改；合法值不會以 `--` 開頭，無誤判。單破折號負值（`-1`）仍接受，符合派工包規則。
- 測試：D-07 6 種非物件＋合法物件、無 payload、非法 JSON、無前綴；D-08 四案例；未呼叫 adb／子行程。

## 資訊
1. `expect(() => data.runId).not.toThrow()` 屬形式性斷言；實質保護來自 `toEqual({ unparsed })`。
2. 字串 JSON 的 `unparsed` 保留含引號原文（如 `"str"`），符合「原始 JSON 字串」。

## 限制與 Manager 補強
- 子代理無 git 工具；Manager 以 `git status`／`git diff --numstat` 確認：`spike-c-lib.ts +34/-15`、新增測試檔 55 行，其他僅既有未追蹤 `.qwen/` → VERIFIED。
