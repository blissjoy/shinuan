/** 存檔版本較新時的首頁鎖定（D-263-39、40；手機與網頁共用）。 */

/** 存檔為較新版本時不遷移、不覆寫，首頁顯示此提示並停用互動。 */
export const FUTURE_SAVE_NOTICE = '存檔版本較新，請更新 App';

/** D-263-40 (2)／P-10 B2：首頁四顆互動按鈕（摸頭、餵食、睡覺／醒來、喝水）的停用狀態；存檔版本較新鎖定時全部停用。 */
export function homeInteractionDisabled(futureLocked: boolean): {
  readonly pet: boolean;
  readonly eat: boolean;
  readonly sleep: boolean;
  readonly water: boolean;
} {
  return { pet: futureLocked, eat: futureLocked, sleep: futureLocked, water: futureLocked };
}

/** N8：點舞台本身（摸頭）是否停用；與摸頭按鈕同一旗標（取自 homeInteractionDisabled）。 */
export function homeStageTapDisabled(futureLocked: boolean): boolean {
  return homeInteractionDisabled(futureLocked).pet;
}
