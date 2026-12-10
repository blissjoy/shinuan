package com.shinuan.vslice

import android.util.Base64
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.File

/**
 * 槽位 PNG 暫存檔（R7 問題 1 修正）。
 *
 * `@rive-app/react-native` 0.5.18 新 Runtime（experimental，預設）的 referencedAssets 只解析
 * `sourceUrl`／`sourceAssetId`／`sourceAsset`，會忽略 `{ image: RiveImage }`，所以槽位 PNG 必須
 * 先寫成 App 私有快取檔，再以 `file://` sourceUrl 交給 Runtime（與 PR #180 spike 已驗證的做法相同）。
 * 只寫入 `cacheDir/rive-slots/`，檔名只允許英數、底線、連字號與 `.png`。
 */
class SlotFilesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = NAME

  private fun dir(): File = File(reactApplicationContext.cacheDir, "rive-slots")

  private fun safeFile(fileName: String): File? =
    if (SAFE_NAME.matches(fileName)) File(dir(), fileName) else null

  /** 清空暫存目錄（App 啟動後第一次掛載舞台前呼叫，避免殘留舊檔）。 */
  @ReactMethod
  fun clear(promise: Promise) {
    try {
      val d = dir()
      if (!d.exists()) return promise.resolve(null)
      val files = d.listFiles()
      if (files == null) {
        promise.reject("E_SLOT_FILES", "clear 無法列舉目錄：${d.absolutePath}")
        return
      }
      val failed = files.filter { it.exists() && !it.delete() }.map { it.name }
      if (failed.isNotEmpty()) {
        promise.reject("E_SLOT_FILES", "clear 無法刪除 ${failed.size} 個檔案：${failed.joinToString(",")}")
      } else {
        promise.resolve(null)
      }
    } catch (e: Exception) {
      promise.reject("E_SLOT_FILES", "clear 失敗：${e.message}", e)
    }
  }

  /** 將 base64 PNG 寫成暫存檔，回傳 `file://` 絕對路徑。 */
  @ReactMethod
  fun writeBase64(fileName: String, base64: String, promise: Promise) {
    try {
      val f = safeFile(fileName) ?: return promise.reject("E_SLOT_FILES", "不合法的檔名：$fileName")
      dir().mkdirs()
      f.writeBytes(Base64.decode(base64, Base64.DEFAULT))
      promise.resolve("file://${f.absolutePath}")
    } catch (e: Exception) {
      promise.reject("E_SLOT_FILES", "writeBase64 失敗：${e.message}", e)
    }
  }

  /**
   * D8 最小 release 相容：release 包的 Metro 資產 URI 是 drawable 資源名（無 scheme），`fetch` 讀不到
   * （Network request failed）。此方法以資源名讀出打包 PNG 原始位元組，回傳 base64（不做任何解碼或優化）。
   */
  @ReactMethod
  fun readDrawableBase64(resName: String, promise: Promise) {
    try {
      if (!RES_NAME.matches(resName)) return promise.reject("E_SLOT_FILES", "不合法的資源名：$resName")
      val ctx = reactApplicationContext
      // PNG 在 res/drawable；.riv 等非圖片資產在 res/raw。
      var id = ctx.resources.getIdentifier(resName, "drawable", ctx.packageName)
      if (id == 0) id = ctx.resources.getIdentifier(resName, "raw", ctx.packageName)
      if (id == 0) return promise.reject("E_SLOT_FILES", "找不到 drawable／raw 資源：$resName")
      val bytes = ctx.resources.openRawResource(id).use { it.readBytes() }
      promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
    } catch (e: Exception) {
      promise.reject("E_SLOT_FILES", "readDrawableBase64 失敗：${e.message}", e)
    }
  }

  /** 刪除單一暫存檔（不存在視為成功）。 */
  @ReactMethod
  fun remove(fileName: String, promise: Promise) {
    try {
      val f = safeFile(fileName)
      if (f != null && f.exists() && !f.delete()) {
        promise.reject("E_SLOT_FILES", "remove 無法刪除：$fileName")
      } else {
        promise.resolve(null)
      }
    } catch (e: Exception) {
      promise.reject("E_SLOT_FILES", "remove 失敗：${e.message}", e)
    }
  }

  companion object {
    const val NAME = "ShinuanSlotFiles"
    private val SAFE_NAME = Regex("^[A-Za-z0-9_-]+\\.png$")
    private val RES_NAME = Regex("^[a-z0-9_]+$")
  }
}

class SlotFilesPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == SlotFilesModule.NAME) SlotFilesModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      SlotFilesModule.NAME to
        ReactModuleInfo(SlotFilesModule.NAME, SlotFilesModule::class.java.name, false, false, false, false),
    )
  }
}
