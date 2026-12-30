# 拾暖伴伴｜音訊來源與製作注意事項

[Issue #418](https://github.com/blissjoy/shinuan/issues/418) · SHINUAN-AUDIO-01 · 2026-12-30 · 候選封存 r001

## 收錄範圍與來源

PO 提供使用情境與聽感回饋，Codex（GPT-6）撰寫旋律、聲部事件、音色及取樣合成程式。AI 參與編曲和程式撰寫。音訊由 JavaScript 數值運算產生。未呼叫音樂或音效生成服務，未匯入第三方旋律、音檔、實錄、音色庫、MIDI、CC0 或 Gemini 試聽素材。貓聲為數值合成，沒有使用真貓實錄。所有樂器名稱均描述合成音色。

[初版原始需求與方法](https://github.com/blissjoy/shinuan/issues/418#issuecomment-8207177613) 僅涵蓋第一版。後續 PO 指示「晨光我覺得不錯，可以分 白天與晚上的音樂嗎?」及「倒水前面那段聲音很像噪音，同樣的狀況也出現在 拋毛線球、逗貓棒 跟貓門」。道具第三版收到「感覺可以~」的回饋，僅作選版依據。

V1、V2 各從種子 418 依完整腳本順序執行，V3 使用固定時間和頻率。V1 只選晨光，V2 只選月光和倒飼料，V3 取四個 soft 檔。內部證據包 evidence-03 保留三份程式、七支 PCM 母檔、轉檔參數與 chain.json。逐檔核對輸出、母檔和腳本的 SHA-256。編碼器或容器序號不同時即使聲音相同也可能產生不同位元組，應保存實際發行檔。

## 製作踩雷與預防

| 發生的問題 | 下次製作與驗收方式 |
| --- | --- |
| 首版單檔峰值未削波，PO 仍覺得爆音及刺耳 | 同時檢查短時音量、高頻瞬態、音樂與音效疊加。低音量起聽，用耳機和手機喇叭各聽一次，記錄設備、音量、時間點。數值自檢不能代替試聽。 |
| 四種動作共用濾波雜訊，開頭都像沙沙聲 | 分軌單聽前 300 ms，先做水滴、落地、鈴聲、門扣的主體。第三版移除這四支的氣流層，倒飼料保留顆粒聲。 |
| 調小合成振幅後，自動正規化會把聲音拉回去 | 同時調整最終峰值與均方根目標。第三版四檔上限 0.116、目標 0.023。試聽頁音樂 34%、音效 40%，同時只播一個道具音效。正式 App 須另外驗收連點與混播。 |
| 同名舊檔、播放器快取或單獨重跑一段會拿錯版本 | 依清冊挑檔，不批次匯入整個試聽目錄。每個版本在空目錄從頭重跑，核對 SHA-256，再測試實際播放網址。 |
| 小貓門第一輪 Vorbis 解碼少 128 個取樣，約 2.9 ms | 逐檔比較解碼後每聲道取樣數，門聲改用原始 WAV。兩首配樂須另在目標裝置連播三輪，檢查切點、停頓與切換音量。 |
| 初版留言與後續修訂不同，容易把 AI 輔助誤寫成純人工製作 | 每次改版保留指示、工具版本、輸入與成品雜湊。新增實錄、外部樣本或生成服務必須重新查核來源與商用條款。 |

## 發布前門檻

來源及重建紀錄只證明特定輸出可重現。尚缺製作時的帳戶方案與適用服務條款版本證據。由權責人保存去識別化證據並確認權利歸屬、商用範圍及相似性風險，再更新授權狀態。不得把可重現性當成獨占著作權、零侵權保證或發布核准。尚未完成獨立 QA、跨平台實聽和 PO 發布核准。


## 重建與驗收

三份原始腳本均為 Codex 輔助創作，為保留原始雜湊不追改檔頭。以 Node.js v24.22.3 在證據包執行 node verify.cjs，會從空目錄重建各版本，檢查來源程式、母檔與入庫檔的 SHA-256、解碼峰值、樣本數並記錄解碼 PCM 雜湊。encode-final.cjs 僅供在備妥 rebuild/v1、v2、v3 與空 final 目錄的新副本轉檔，不應覆寫已封存的發行檔。

V1、V2 與 V3 混用，音量並未統一。0.116 指 V3 編碼前的峰值上限，有損編碼後可能稍有上浮。App 必須依副檔名與編碼處理 Vorbis 及 PCM，實測 Android 和 Web 的載入、混播、切換與背景暫停。尚未認定全平台相容。

## PO 創作原文節錄

> 請你擔任拾暖伴伴專業音效師，協助製作適合拾暖伴伴使用的 背景音樂、各種音效，必須自己製作，不可有版權問題~
> 背景音樂要輕快，不要有重低音、鼓聲 等不符合使用情境的音樂~
> 音效部份不行，他爆音太大，整個好噪，你有試聽過嗎

各版均於 2026-12-30 製作。這些是編曲與修訂指示，沒有另送音樂模型的提示詞。

## 檔名與追溯

[完整創作指示、重建指令及 SHA-256](https://github.com/blissjoy/shinuan/issues/418#issuecomment-8211689252)。內部封存包 audio-r001 保留原始程式和母檔，執行 node rebuild.cjs 逐檔比對。下表及登錄冊以封存包相對位置定位來源。

依 event 選取變體。id 為事件加 __v01 等固定變體鍵，換聲音保留 id 並遞增 revision 與檔名 __r001，舊版留存於歷史。新增輪播聲使用 __v02，新事件另立 event。音檔暫列 provisional，未核准上架。

## 貓咪情緒試聽版 07

PO 回饋「期待食物、想玩、剛睡醒 聽起來像狗叫聲」、「疑惑的 尾音要拉高」、「剛睡醒的聲音應該再弱一點」、「開心的聲音應該比較輕快」。使用 cats-v4.cjs 的連續音高與母音共鳴，避免雙短聲及悶箱感。疑惑尾音約 795 Hz，睡醒在正規化後衰減 4 dB，原撒嬌改為 0.49 秒生氣，另製 0.56 秒輕快撒嬌。AU-07 至 AU-13 為合成候選，與原訂實錄不同，須另行試聽核准。

|編號|聲音|事件|程式原始輸出|
|---|---|---|---|
|AU-01D|晨光|bgm_home_warm_day|source/v1.cjs → 01_morning.wav|
|AU-01N|月光|bgm_home_warm_night|source/v2.cjs → 02_moon.wav|
|AU-02|倒飼料|sfx_pour_kibble|source/v2.cjs → 04_kibble.wav|
|AU-03|倒水|sfx_pour_water|source/v3.cjs → 05_water_soft.wav|
|AU-04|拋毛線球|sfx_ball_toss|source/v3.cjs → 06_ball_soft.wav|
|AU-05|逗貓棒|sfx_feather_wand|source/v3.cjs → 07_feather_soft.wav|
|AU-06|小貓門|sfx_cat_door_open|source/v3.cjs → 08_door_soft.wav|
|AU-07a|開心撒嬌|sfx_cat_happy_meow|source/cats-v4.cjs → cat_happy.wav|
|AU-07b|舒服呼嚕|sfx_cat_content_purr|source/cats-v4.cjs → cat_purr.wav|
|AU-08|委屈抗議|sfx_cat_protest|source/cats-v4.cjs → cat_protest.wav|
|AU-09|期待食物|sfx_cat_food_anticipation|source/cats-v4.cjs → cat_food.wav|
|AU-10|想玩|sfx_cat_play_invite|source/cats-v4.cjs → cat_play.wav|
|AU-11|剛睡醒|sfx_cat_wake_up|source/cats-v4.cjs → cat_wake.wav|
|AU-12|疑惑|sfx_cat_curious|source/cats-v4.cjs → cat_curious.wav|
|AU-13|生氣|sfx_cat_angry|source/cats-v4.cjs → cat_angry.wav|
