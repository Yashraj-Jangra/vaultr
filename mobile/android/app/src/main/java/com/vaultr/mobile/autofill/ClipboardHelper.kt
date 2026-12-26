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
    private const val PREFS_NAME = "vaultr_clipboard_clear_state"
    private const val KEY_PENDING_TS = "pending_clear_timestamp"
    private const val KEY_EXPIRE_AT_MS = "pending_expire_at_ms"
    private const val REQUEST_CODE_CLEAR = 7310
    private val mainHandler = Handler(Looper.getMainLooper())
    private var pendingRunnable: Runnable? = null

    private fun clearPendingState(context: Context) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_PENDING_TS)
            .remove(KEY_EXPIRE_AT_MS)
            .apply()
    }

    private fun recordPendingState(context: Context, expectedTimestamp: Long, expireAtMs: Long) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_PENDING_TS, expectedTimestamp)
            .putLong(KEY_EXPIRE_AT_MS, expireAtMs)
            .apply()
    }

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
        clearPendingState(appContext)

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
        val expireAtMs = System.currentTimeMillis() + delayMs
        recordPendingState(appContext, clipTimestamp, expireAtMs)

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

    /** Retries an overdue clipboard clear once VaultR regains input focus (Android 10+ background restriction). */
    fun flushPendingClear(context: Context) {
        val appContext = context.applicationContext
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val pendingTs = prefs.getLong(KEY_PENDING_TS, 0L)
        val expireAtMs = prefs.getLong(KEY_EXPIRE_AT_MS, 0L)
        if (pendingTs > 0L && expireAtMs > 0L && System.currentTimeMillis() >= expireAtMs) {
            clearIfUnchanged(appContext, pendingTs)
        }
    }

    fun clearIfUnchanged(context: Context, expectedTimestamp: Long) {
        val appContext = context.applicationContext
        val clipboard = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        try {
            // Compare ClipDescription.timestamp without reading clipboard contents (avoids Android 12+ paste toast)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && expectedTimestamp > 0L) {
                if (!clipboard.hasPrimaryClip()) {
                    clearPendingState(appContext)
                    return
                }
                val description = clipboard.primaryClipDescription
                if (description == null) {
                    // Android 10+ returns null while lacking focus; keep pending expiry for flushPendingClear()
                    return
                }
                if (description.timestamp != expectedTimestamp) {
                    clearPendingState(appContext)
                    return
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                clipboard.clearPrimaryClip()
            } else {
                clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
            }
            clearPendingState(appContext)
        } catch (_: Exception) {}
    }
}
