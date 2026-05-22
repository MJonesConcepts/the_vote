package co.iswi.app

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.telecom.*
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

class IswiConnectionService : ConnectionService() {

    companion object {
        const val TAG = "IswiCall"
        const val ACTION_ANSWER = "co.iswi.app.ANSWER"
        const val ACTION_STOP   = "co.iswi.app.STOP"
        const val ACTION_END    = "co.iswi.app.END"
        const val NOTIF_ID      = 1001
        const val CHANNEL_ID    = "iswi_calls"

        @Volatile var activeConnection: IswiConnection? = null
    }

    private var ringtone: Ringtone? = null
    private var wakeLock: PowerManager.WakeLock? = null

    // ── onStartCommand ───────────────────────────────────────────────────────

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        Log.e(TAG, "onStartCommand action=$action")

        when (action) {
            ACTION_STOP -> {
                stopRingtoneAndWakeLock()
                activeConnection?.apply {
                    setDisconnected(DisconnectCause(DisconnectCause.REJECTED))
                    destroy()
                }
                activeConnection = null
                IswiApplication.clearPendingCall(this)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_ANSWER -> {
                stopRingtoneAndWakeLock()
                activeConnection?.setActive()
                IswiApplication.clearPendingCall(this)
                return START_NOT_STICKY
            }
            ACTION_END -> {
                activeConnection?.apply {
                    setDisconnected(DisconnectCause(DisconnectCause.LOCAL))
                    destroy()
                }
                activeConnection = null
                stopRingtoneAndWakeLock()
                IswiApplication.clearPendingCall(this)
                stopSelf()
                return START_NOT_STICKY
            }
        }

        // ── New incoming call ────────────────────────────────────────────────
        val callerName     = intent?.getStringExtra("callerName")     ?: "Unknown"
        val callerId       = intent?.getStringExtra("callerId")       ?: ""
        val conversationId = intent?.getStringExtra("conversationId") ?: ""
        val mode           = intent?.getStringExtra("mode")           ?: "voice"
        Log.e(TAG, "Incoming call from $callerName")

        // 1. Channel + startForeground with mediaPlayback (required within 5s on API 34+).
        //    onShowIncomingCallUi() upgrades to phoneCall type once Telecom confirms the call.
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        ensureChannel(nm)

        val basicNotif = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Incoming $mode call")
            .setContentText(callerName)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setSilent(true)
            .build()

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, basicNotif,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            } else {
                startForeground(NOTIF_ID, basicNotif)
            }
        } catch (e: Exception) {
            Log.e(TAG, "startForeground(media) failed: ${e.message}")
        }

        // 2. WakeLock — wakes screen so notification is visible
        val pm = getSystemService(POWER_SERVICE) as? PowerManager
        wakeLock = pm?.newWakeLock(
            PowerManager.FULL_WAKE_LOCK or
            PowerManager.ACQUIRE_CAUSES_WAKEUP or
            PowerManager.ON_AFTER_RELEASE,
            "iswi:call"
        )?.also { it.acquire(46000) }

        // 3. Ringtone — use USAGE_NOTIFICATION_RINGTONE so Samsung routes to speaker
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        ringtone = RingtoneManager.getRingtone(this, uri)?.also { r ->
            r.audioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) r.isLooping = true
            r.play()
        }

        // 4. Auto-stop after 45s
        Handler(Looper.getMainLooper()).postDelayed({
            Log.e(TAG, "Auto-stop 45s")
            stopRingtoneAndWakeLock()
            IswiApplication.clearPendingCall(this)
            stopSelf()
        }, 45000)

        // 5. Clean up any stale active connection from a previous call.
        //    If activeConnection is still registered with Telecom, Samsung treats the
        //    new call as "waiting" and suppresses the full incoming call UI.
        activeConnection?.let {
            Log.e(TAG, "Clearing stale Telecom connection before new incoming call")
            it.setDisconnected(DisconnectCause(DisconnectCause.LOCAL))
            it.destroy()
            activeConnection = null
        }

        // 6. Register call with Telecom — triggers onCreateIncomingConnection() + onShowIncomingCallUi()
        try {
            val tm = getSystemService(TELECOM_SERVICE) as? TelecomManager
            val extras = android.os.Bundle().apply {
                putString("callerName",     callerName)
                putString("callerId",       callerId)
                putString("conversationId", conversationId)
                putString("mode",           mode)
            }
            tm?.addNewIncomingCall(IswiApplication.getPhoneAccountHandle(this), extras)
            Log.e(TAG, "addNewIncomingCall sent")
            IswiApplication.clearPendingCall(this)
        } catch (e: Exception) {
            Log.e(TAG, "addNewIncomingCall failed: ${e.message}")
        }

        // 6. Post CallStyle notification now as a Samsung fallback —
        //    onShowIncomingCallUi() may not fire reliably on all Samsung devices.
        postCallStyleNotification(callerName, callerId, conversationId, mode)

        return START_NOT_STICKY
    }

    // ── ConnectionService callbacks ──────────────────────────────────────────

    override fun onCreateIncomingConnection(
        ignored: PhoneAccountHandle,
        request: ConnectionRequest
    ): Connection {
        Log.e(TAG, "onCreateIncomingConnection")
        val ex = request.extras
        val callerName     = ex?.getString("callerName",     "Unknown") ?: "Unknown"
        val callerId       = ex?.getString("callerId",       "")        ?: ""
        val conversationId = ex?.getString("conversationId", "")        ?: ""
        val mode           = ex?.getString("mode",           "voice")   ?: "voice"

        val conn = IswiConnection(this, callerName, callerId, conversationId, mode)
        conn.setAddress(Uri.fromParts("tel", callerId, null), TelecomManager.PRESENTATION_ALLOWED)
        conn.setCallerDisplayName(callerName, TelecomManager.PRESENTATION_ALLOWED)
        conn.setRinging()
        conn.setInitialized()
        activeConnection = conn
        return conn
    }

    override fun onCreateOutgoingConnection(h: PhoneAccountHandle, r: ConnectionRequest): Connection? = null

    override fun onCreateIncomingConnectionFailed(h: PhoneAccountHandle, r: ConnectionRequest) {
        Log.e(TAG, "onCreateIncomingConnectionFailed")
        stopRingtoneAndWakeLock()
        IswiApplication.clearPendingCall(this)
        stopSelf()
    }

    // ── Notification ─────────────────────────────────────────────────────────

    fun postCallStyleNotification(
        callerName: String,
        callerId: String,
        conversationId: String,
        mode: String
    ) {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager

        val declinePi = PendingIntent.getBroadcast(this, 10,
            Intent(this, IswiCallReceiver::class.java).apply {
                action = IswiCallReceiver.ACTION_DECLINE
                putExtra("conversationId", conversationId)
                putExtra("callerId",       callerId)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        val answerPi = PendingIntent.getActivity(this, 11,
            Intent(this, MainActivity::class.java)
                .setAction(MainActivity.ACTION_ACCEPT_CALL)
                .putExtra("conversationId", conversationId)
                .putExtra("callerId",       callerId)
                .putExtra("callerName",     callerName)
                .putExtra("mode",           mode)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(callerName)
            .setContentText("Incoming $mode call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setAutoCancel(false)
            .setShowWhen(false)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val caller = Person.Builder().setName(callerName).setImportant(true).build()
            builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, declinePi, answerPi))
        } else {
            builder.addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
            builder.addAction(android.R.drawable.ic_menu_call, "Answer", answerPi)
        }

        // Full-screen intent — overrides Samsung Edge Lighting so the screen wakes fully
        // and IncomingCallActivity appears instead of just a pulsing edge + caller ID.
        val canFsi = Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()
        if (canFsi) {
            val fsi = PendingIntent.getActivity(this, 12,
                Intent(this, IncomingCallActivity::class.java)
                    .putExtra("conversationId", conversationId)
                    .putExtra("callerId",       callerId)
                    .putExtra("callerName",     callerName)
                    .putExtra("mode",           mode)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            builder.setFullScreenIntent(fsi, true)
        }

        val notification = builder.build()

        // Upgrade foreground service type to phoneCall now that Telecom has the call registered.
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL)
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (e: Exception) {
            Log.e(TAG, "startForeground(phoneCall) failed: ${e.message} — falling back")
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIF_ID, notification,
                        android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
                } else {
                    startForeground(NOTIF_ID, notification)
                }
            } catch (e2: Exception) {
                nm.notify(NOTIF_ID, notification)
            }
        }

        Log.e(TAG, "CallStyle notification posted canFsi=$canFsi")
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    @Suppress("DEPRECATION")
    fun stopRingtoneAndWakeLock() {
        ringtone?.let { try { it.stop() } catch (e: Exception) {} }
        ringtone = null
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        stopForeground(true)
    }

    private fun ensureChannel(nm: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try { nm.deleteNotificationChannel(CHANNEL_ID) } catch (e: Exception) {}
            val ch = android.app.NotificationChannel(
                CHANNEL_ID, "Incoming Calls", NotificationManager.IMPORTANCE_HIGH
            ).apply {
                setSound(null, null)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 200, 500)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) setBypassDnd(true)
            }
            nm.createNotificationChannel(ch)
        }
    }

    // ── Connection ────────────────────────────────────────────────────────────

    class IswiConnection(
        private val service: IswiConnectionService,
        private val callerName: String,
        val callerId: String,
        val conversationId: String,
        val mode: String
    ) : Connection() {

        override fun onShowIncomingCallUi() {
            Log.e(TAG, "onShowIncomingCallUi — launching IncomingCallActivity via Telecom-approved path")
            // MANAGE_OWN_CALLS apps are explicitly exempt from Android 14+ background
            // activity start restrictions when launching from this Telecom callback.
            // No FSI is used — FSI + addNewIncomingCall() simultaneously causes
            // Samsung to suppress the activity behind the keyguard.
            try {
                service.startActivity(
                    Intent(service, IncomingCallActivity::class.java)
                        .putExtra("conversationId", conversationId)
                        .putExtra("callerId",       callerId)
                        .putExtra("callerName",     callerName)
                        .putExtra("mode",           mode)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                )
            } catch (e: Exception) {
                Log.e(TAG, "IncomingCallActivity launch failed: ${e.message}")
            }
            service.postCallStyleNotification(callerName, callerId, conversationId, mode)
        }

        override fun onAnswer() {
            setActive()
        }

        override fun onAnswer(videoState: Int) {
            setActive()
        }

        override fun onReject() {
            setDisconnected(DisconnectCause(DisconnectCause.REJECTED))
            destroy()
            activeConnection = null
            service.stopRingtoneAndWakeLock()
            IswiApplication.clearPendingCall(service)
        }

        override fun onDisconnect() {
            setDisconnected(DisconnectCause(DisconnectCause.LOCAL))
            destroy()
            activeConnection = null
            service.stopRingtoneAndWakeLock()
        }

        override fun onHold()   = setOnHold()
        override fun onUnhold() = setActive()
    }
}
