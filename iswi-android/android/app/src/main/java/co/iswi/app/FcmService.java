package co.iswi.app;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class FcmService extends FirebaseMessagingService {

    static final String TAG              = "IswiFcm";
    static final String CALL_CHANNEL_ID  = "iswi_incoming_call";
    static final int    CALL_NOTIF_ID    = 1001;

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        Log.d(TAG, "FCM token: " + token);
        getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
            .edit().putString("fcm_token", token).apply();
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        Log.d(TAG, "FCM data: " + data);

        String event = data.get("event");

        // Caller ended or rejected — stop ring and dismiss notification immediately
        if ("call:end".equals(event) || "call:reject".equals(event)) {
            Log.d(TAG, "Received " + event + " — stopping ring");
            stopService(new android.content.Intent(this, RingService.class));
            ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE))
                .cancel(CALL_NOTIF_ID);
            return;
        }

        if (!"call:invite".equals(event)) return;

        // App is in foreground — web app's socket handles the call UI, same as
        // the Windows desktop check: if (mainWindow.isVisible()) return;
        if (isAppInForeground()) {
            Log.d(TAG, "App foreground — skipping native notification");
            return;
        }

        String callerName     = getOrDefault(data, "callerName",     "Unknown");
        String callerId       = getOrDefault(data, "callerId",       "");
        String conversationId = getOrDefault(data, "conversationId", "");
        String mode           = getOrDefault(data, "mode",           "voice");

        showCallNotification(callerName, callerId, conversationId, mode);
    }

    void showCallNotification(String callerName, String callerId,
                              String conversationId, String mode) {
        NotificationManager nm =
            (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        ensureCallChannel(nm);

        // Start looping ringtone in foreground service
        startService(new Intent(this, RingService.class)
            .setAction(RingService.ACTION_START));

        // Decline — broadcast is fine, no need for foreground
        Intent declineInt = new Intent(this, CallActionReceiver.class)
            .setAction(CallActionReceiver.ACTION_DECLINE)
            .putExtra("conversationId", conversationId)
            .putExtra("callerId", callerId);
        PendingIntent declinePi = PendingIntent.getBroadcast(
            this, 0, declineInt,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Answer — must be getActivity() not getBroadcast() so Android grants
        // foreground launch privilege when the notification button is tapped
        Intent answerInt = new Intent(this, MainActivity.class)
            .setAction(MainActivity.ACTION_ACCEPT_CALL)
            .putExtra("conversationId", conversationId)
            .putExtra("callerId",       callerId)
            .putExtra("callerName",     callerName)
            .putExtra("mode",           mode)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent answerPi = PendingIntent.getActivity(
            this, 1, answerInt,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Tap on notification body — open app to memos page with call data
        Intent contentInt = new Intent(this, MainActivity.class)
            .setAction(MainActivity.ACTION_INCOMING_CALL)
            .putExtra("conversationId", conversationId)
            .putExtra("callerId",       callerId)
            .putExtra("callerName",     callerName)
            .putExtra("mode",           mode)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
            this, 2, contentInt,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CALL_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(callerName)
            .setContentText("Incoming " + mode + " call")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            // VISIBILITY_PUBLIC shows the full notification on the lock screen
            // without requiring USE_FULL_SCREEN_INTENT — same as WhatsApp
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setShowWhen(false)
            .setColorized(true)
            .setContentIntent(contentPi);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Person caller = new Person.Builder()
                .setName(callerName)
                .setImportant(true)
                .build();
            b.setStyle(NotificationCompat.CallStyle.forIncomingCall(
                caller, declinePi, answerPi));
        } else {
            b.addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
             .addAction(android.R.drawable.ic_menu_call,               "Answer",  answerPi);
        }

        nm.notify(CALL_NOTIF_ID, b.build());
    }

    static void ensureCallChannel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CALL_CHANNEL_ID, "Incoming Calls",
                NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Iswi incoming call alerts");
            ch.enableVibration(true);
            // Show full notification content on lock screen — no special
            // permissions required, same approach as WhatsApp and Teams
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }

    private boolean isAppInForeground() {
        ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
        ActivityManager.getMyMemoryState(info);
        return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
            || info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE;
    }

    private static String getOrDefault(Map<String, String> m, String k, String def) {
        String v = m.get(k);
        return (v != null && !v.isEmpty()) ? v : def;
    }
}
