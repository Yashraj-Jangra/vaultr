package com.vaultr.mobile.autofill

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ClipboardClearReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val expectedTs = intent.getLongExtra(ClipboardHelper.EXTRA_CLIP_TIMESTAMP, -1L)
        ClipboardHelper.clearIfUnchanged(context.applicationContext, expectedTs)
    }
}
