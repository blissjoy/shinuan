// @shinuan/config-loader/pure 的原始碼使用 TextDecoder／structuredClone；
// RN 型別組態未含這兩個全域，於此補型別宣告（只影響型別檢查，不產生執行期程式碼）。
declare function structuredClone<T>(value: T): T;
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(input?: Uint8Array): string;
}
