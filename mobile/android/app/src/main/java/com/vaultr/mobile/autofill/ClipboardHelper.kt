package com.vaultr.mobile.autofill

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock

object ClipboardHelper {
    const val EXTRA_CLIP_TIMESTAMP = "extra_clip_timestamp"
    private const val REQUEST_CODE_CLEAR = 7310
    private val mainHandler = Handler(Looper.getMainLooper())
    private var pendingRunnable: Runnable? = null

    fun copySensitive(context: Context, label: String, value: String, clearAfterSeconds: Int) {
        val appContext = context.applicationContext
        val clipboard = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return

        val clip = ClipData.newPlainText(label, value).apply {
            val extras = PersistableBundle().apply {
                val sensitiveKey = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    ClipDescription.EXTRA_IS_SENSITIVE
                } else {
                    "android.content.extra.IS_SENSITIVE"
                }
                putBoolean(sensitiveKey, true)
            }
            description.extras = extras
        }

        clipboard.setPrimaryClip(clip)

        pendingRunnable?.let { mainHandler.removeCallbacks(it) }
        pendingRunnable = null

        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        val cancelIntent = PendingIntent.getBroadcast(
            appContext,
            REQUEST_CODE_CLEAR,
            Intent(appContext, ClipboardClearReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager?.cancel(cancelIntent)

        if (clearAfterSeconds <= 0) return

        val clipTimestamp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            clipboard.primaryClipDescription?.timestamp ?: System.currentTimeMillis()
        } else {
            -1L
        }

        val delayMs = clearAfterSeconds.toLong() * 1000L

        val alarmIntent = PendingIntent.getBroadcast(
            appContext,
            REQUEST_CODE_CLEAR,
            Intent(appContext, ClipboardClearReceiver::class.java).apply {
                putExtra(EXTRA_CLIP_TIMESTAMP, clipTimestamp)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager?.set(
            AlarmManager.ELAPSED_REALTIME,
            SystemClock.elapsedRealtime() + delayMs,
            alarmIntent
        )

        val runnable = Runnable {
            clearIfUnchanged(appContext, clipTimestamp)
        }
        pendingRunnable = runnable
        mainHandler.postDelayed(runnable, delayMs)
    }

    fun clearIfUnchanged(context: Context, expectedTimestamp: Long) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        try {
            // Compare ClipDescription.timestamp without reading clipboard contents (avoids Android 12+ paste toast)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && expectedTimestamp > 0L) {
                val currentTs = clipboard.primaryClipDescription?.timestamp ?: -1L
                if (currentTs != expectedTimestamp) {
                    return
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                clipboard.clearPrimaryClip()
            } else {
                clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
            }
        } catch (_: Exception) {}
    }
}
