package com.shinuan.vslice.overlay

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar

/** 貓自己回家吃喝時的一般通知（PRD §8.B.4 第 10 點）。只在系統已允許通知時顯示，不另外詢問權限。 */
object HomeNotice {
  private const val CHANNEL_ID = "shinuan_home"
  private const val NOTIFICATION_ID = 24802
  private const val QUIET_FROM_HOUR = 23
  private const val QUIET_UNTIL_HOUR = 7

  /** 只有自己回家吃喝，且 App 不在前景時才通知。 */
  fun isNeeded(stopReason: String, appInForeground: Boolean): Boolean = stopReason == "self-feeding" && !appInForeground

  /** 本地 23:00～07:00 照樣顯示，但不出聲、不震動。 */
  fun isQuiet(hourOfDay: Int): Boolean = hourOfDay >= QUIET_FROM_HOUR || hourOfDay < QUIET_UNTIL_HOUR

  fun show(context: Context, kittenName: String) {
    if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL_ID, "回家通知", NotificationManager.IMPORTANCE_DEFAULT))
    }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      PendingIntent.getActivity(context, 2, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    nm.notify(
      NOTIFICATION_ID,
      NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(com.shinuan.vslice.R.mipmap.ic_oba)
        .setContentTitle("$kittenName 回家吃喝了")
        .setContentIntent(open)
        .setAutoCancel(true)
        .setSilent(isQuiet(Calendar.getInstance().get(Calendar.HOUR_OF_DAY)))
        .build(),
    )
  }
}
