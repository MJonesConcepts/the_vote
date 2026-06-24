package co.iswi_linc.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class IswiFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_SECURITY = "iswi_security_v1";
    private static final int LOGIN_APPROVAL_NOTIFICATION_ID = 8601;

    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        IswiCallStore.saveFcmToken(this, token);
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        if (data == null || data.isEmpty()) return;

        String event = data.get("event");
        if ("login:approval".equals(event)) {
            showLoginApprovalNotification(data);
            return;
        }
        if ("call:end".equals(event)) {
            IswiCallForegroundService.endIncoming(this, data.get("conversationId"));
            return;
        }
        if (!"call:invite".equals(event) && event != null && !event.isEmpty()) return;

        IswiCallForegroundService.startIncoming(this, new IswiCallPayload(
            data.get("callerName"),
            data.get("callerId"),
            data.get("conversationId"),
            data.get("mode"),
            data.get("createdAt"),
            false
        ));
    }

    private void showLoginApprovalNotification(Map<String, String> data) {
        wakeForLoginApproval();
        ensureSecurityChannel();
        String title = valueOrDefault(data.get("title"), "Approve new sign-in");
        String body = valueOrDefault(data.get("body"), "A new device is trying to sign in. Permit it only if this was you.");

        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(MainActivity.ACTION_OPEN_NOTIFICATIONS);
        intent.putExtra("challengeId", valueOrDefault(data.get("challengeId"), ""));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            LOGIN_APPROVAL_NOTIFICATION_ID,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_SECURITY)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setVibrate(new long[] { 0, 350, 180, 350 })
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(this).notify(LOGIN_APPROVAL_NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Android 13+ notification permission may be disabled. The in-app notification remains available.
        }
    }

    private void wakeForLoginApproval() {
        try {
            PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (powerManager == null) return;
            PowerManager.WakeLock wakeLock = powerManager.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK |
                    PowerManager.ACQUIRE_CAUSES_WAKEUP |
                    PowerManager.ON_AFTER_RELEASE,
                "IswiLinc:LoginApprovalWake"
            );
            wakeLock.acquire(5000);
        } catch (Exception ignored) {
            // The notification still posts if the device refuses a wake request.
        }
    }

    private void ensureSecurityChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(CHANNEL_SECURITY) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_SECURITY,
            "Security alerts",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Sign-in approval and account security alerts");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 350, 180, 350 });
        manager.createNotificationChannel(channel);
    }

    private static String valueOrDefault(String value, String fallback) {
        return value == null || value.trim().isEmpty() ? fallback : value;
    }
}
