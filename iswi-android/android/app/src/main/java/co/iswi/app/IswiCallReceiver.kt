package co.iswi.app

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class IswiCallReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_ANSWER  = "co.iswi.app.ANSWER_CALL"
        const val ACTION_DECLINE = "co.iswi.app.DECLINE_CALL"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action         = intent.action
        val conversationId = intent.getStringExtra("conversationId")
        val callerId       = intent.getStringExtra("callerId")
        val callerName     = intent.getStringExtra("callerName")
        val mode           = intent.getStringExtra("mode")

        // Stop ringtone / WakeLock in :telecom process and dismiss notification
        context.startService(Intent(context, IswiConnectionService::class.java)
            .setAction(if (action == ACTION_ANSWER) IswiConnectionService.ACTION_ANSWER
                       else IswiConnectionService.ACTION_STOP))

        (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
            .cancel(IswiConnectionService.NOTIF_ID)

        when (action) {
            ACTION_ANSWER -> {
                Log.d(IswiConnectionService.TAG, "Answered: $conversationId")

                val authToken = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                    .getString("auth_token", "") ?: ""

                if (authToken.isNotEmpty() && conversationId != null && callerId != null) {
                    Thread {
                        try {
                            val url = java.net.URL("https://api.iswi.co.za/api/v1/messaging/call-accept")
                            val conn = url.openConnection() as java.net.HttpURLConnection
                            conn.requestMethod = "POST"
                            conn.setRequestProperty("Content-Type", "application/json")
                            conn.setRequestProperty("Authorization", "Bearer $authToken")
                            conn.doOutput = true
                            conn.outputStream.write(
                                """{"conversationId":"$conversationId","callerId":"$callerId"}"""
                                    .toByteArray()
                            )
                            Log.d(IswiConnectionService.TAG, "call-accept: ${conn.responseCode}")
                            conn.disconnect()
                        } catch (e: Exception) {
                            Log.e(IswiConnectionService.TAG, "call-accept failed: ${e.message}")
                        }
                    }.start()
                }

                context.startActivity(
                    Intent(context, MainActivity::class.java)
                        .setAction(MainActivity.ACTION_ACCEPT_CALL)
                        .putExtra("conversationId", conversationId)
                        .putExtra("callerId",       callerId)
                        .putExtra("callerName",     callerName)
                        .putExtra("mode",           mode)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                )
            }

            ACTION_DECLINE -> {
                Log.d(IswiConnectionService.TAG, "Declined: $conversationId")

                val authToken = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                    .getString("auth_token", "") ?: ""

                Thread {
                    var token = authToken
                    repeat(5) {
                        if (token.isEmpty()) {
                            Thread.sleep(1000)
                            token = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                                .getString("auth_token", "") ?: ""
                        }
                    }
                    if (token.isEmpty() || conversationId == null || callerId == null) return@Thread
                    try {
                        val url = java.net.URL("https://api.iswi.co.za/api/v1/messaging/call-reject")
                        val conn = url.openConnection() as java.net.HttpURLConnection
                        conn.requestMethod = "POST"
                        conn.setRequestProperty("Content-Type", "application/json")
                        conn.setRequestProperty("Authorization", "Bearer $token")
                        conn.doOutput = true
                        conn.outputStream.write(
                            """{"conversationId":"$conversationId","callerId":"$callerId"}"""
                                .toByteArray()
                        )
                        Log.d(IswiConnectionService.TAG, "call-reject: ${conn.responseCode}")
                        conn.disconnect()
                    } catch (e: Exception) {
                        Log.e(IswiConnectionService.TAG, "call-reject failed: ${e.message}")
                    }
                }.start()
            }
        }
    }
}
