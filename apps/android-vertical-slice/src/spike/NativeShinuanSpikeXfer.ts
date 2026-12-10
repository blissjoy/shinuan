/**
 * #190 第一段 spike 方案 T：RN 0.88.1 內建 TurboModule（codegen）ArrayBuffer 傳遞。
 *
 * 拷貝次數依據（讀 node_modules 內 react-native 0.88.1 原始碼，路徑相對 node_modules/react-native/）：
 *
 * 一、型別支援
 * - TS spec 的 `ArrayBuffer` 由 @react-native/codegen 解析為 ArrayBufferTypeAnnotation：
 *   node_modules/@react-native/codegen/lib/parsers/parsers-primitives.js 第 73–77 行（emitArrayBuffer）、
 *   第 313 行（對映表 `ArrayBuffer: emitArrayBuffer`）。
 * - Java spec 對映成 com.facebook.react.bridge.ArrayBuffer：
 *   codegen/lib/generators/modules/GenerateModuleJavaSpec.js 第 211–213、294–296 行；
 *   同步方法（回傳非 void、非 Promise）加 @ReactMethod(isBlockingSynchronousMethod = true)：第 461、470 行。
 * - 限制：Promise<ArrayBuffer> 在 Android／iOS 不支援，只能同步回傳或當參數：
 *   codegen/lib/generators/modules/Utils.js 第 33–43 行。故本 spike 兩個方法都是同步方法。
 *
 * 二、拷貝次數（兩個方向都不經 JS 層之外的額外拷貝，即「零傳遞拷貝」；原生端填資料／讀資料是各自的運算）
 * - 原生→JS：Kotlin 以 ByteBuffer.allocateDirect 配置 direct buffer（com.facebook.react.bridge.ArrayBuffer(size)，
 *   ReactAndroid/src/main/java/com/facebook/react/bridge/ArrayBuffer.kt 第 43、165–168 行），owning=true。
 *   同步回傳時 ReactAndroid 的 JavaTurboModule.cpp（ReactCommon/react/nativemodule/core/platform/android/ReactCommon/
 *   JavaTurboModule.cpp）第 1046–1070 行 ArrayBufferKind 分支呼叫 JArrayBuffer::toJSBuffer；
 *   ReactAndroid/src/main/jni/react/jni/JArrayBuffer.cpp 第 103–120 行：owningBytes_ 為 true 時直接回傳同一個
 *   MutableBuffer（不複製），包成 jsi::ArrayBuffer（JavaTurboModule.cpp 第 1066–1069 行）。
 *   該 MutableBuffer 是 JByteBufferMutableBuffer（ReactAndroid/src/main/jni/react/jni/JByteBufferMutableBuffer.h 第
 *   16–55 行，標頭註解「zero-copy JS ArrayBuffer access」），data() 直接回傳 direct buffer 位址。
 *   結論：JS 取得的 ArrayBuffer 與 Kotlin 的 direct ByteBuffer 是同一塊記憶體，傳遞 0 次拷貝。
 *   （若 Kotlin 回傳「非 owning」的 ArrayBuffer 才會被複製：JArrayBuffer.cpp 第 122–126 行；本 spike 不這樣做。）
 * - JS→原生：參數轉換在 JavaTurboModule.cpp 第 484–508 行。JS 端 `new ArrayBuffer()` 是 Hermes 堆內位元組，
 *   tryGetMutableBuffer 回 null → 同步呼叫走第 501–504 行 JArrayBuffer::createUnowned（JArrayBuffer.cpp 第 81–88 行）：
 *   以 wrapBytes 把 JS 位元組「借」給 Kotlin（direct ByteBuffer 指向 JS 堆），不複製；呼叫返回後 JNIArgs 解構子
 *   （JavaTurboModule.cpp 第 87–93 行）撤銷借用，之後再存取會丟 IllegalStateException（ArrayBuffer.kt 第 79–85 行）。
 *   結論：同步 JS→原生 0 次拷貝；非同步（非本 spike）才會走第 506–507 行 createOwned 複製一次（JArrayBuffer.cpp 第 90–101 行）。
 *   注意：若 JS 的 ArrayBuffer 本身是原生支援（tryGetMutableBuffer 非 null，如本模組回傳的那塊），走第 495–496 行 createOwning，亦不複製。
 *
 * 實際耗時仍以裝置實測為準（複製次數以上述原始碼為證據，不以耗時推定）。
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** 原生→JS：回傳 1024×1024×4 bytes，內容由 seed 決定（公式見 spike-xfer.ts expectedByte）。 */
  nativeToJs(seed: number): ArrayBuffer;
  /** JS→原生：接收 1024×1024×4 bytes，回傳原生端抽樣檢查碼（公式見 spike-xfer.ts checksum）。 */
  jsToNative(buffer: ArrayBuffer): number;
}

export default TurboModuleRegistry.get<Spec>('ShinuanSpikeXfer');
