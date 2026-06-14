package co.iswi.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public final class IswiCallManager {
    public static final String PREFS_NAME = "iswi_native";
    public static final String KEY_FCM_TOKEN = "fcmToken";
    public static final String KEY_AUTH_TOKEN = "authToken";
    public static final String KEY_API_URL = "apiUrl";
    public static final String KEY_PENDING_CALL = "pendingCall";

    public static final String ACTION_OPEN_CALL = "co.iswi.app.action.OPEN_CALL";
    public static final String ACTION_ACCEPT_CALL = "co.iswi.app.action.ACCEPT_CALL";
    public static final String ACTION_DECLINE_CALL = "co.iswi.app.action.DECLINE_CALL";
    public static final String ACTION_END_CALL = "co.iswi.app.action.END_CALL";

    private static final String CHANNEL_CALLS = "iswi_calls_v3";
    private static final int CALL_NOTIFICATION_ID = 8401;
    private static final Object ALERT_LOCK = new Object();
    private static Ringtone activeRingtone = null;
    private static Vibrator activeVibrator = null;
    private static volatile boolean appInForeground = false;

    private IswiCallManager() {}

    public static void saveFcmToken(Context context, String token) {
        prefs(context).edit().putString(KEY_FCM_TOKEN, token == null ? "" : token).apply();
    }

    public static void setAppInForeground(boolean inForeground) {
        // If the WebView is active, the socket-driven web UI owns call prompts.
        // Native FCM prompts are only for background/killed delivery.
        appInForeground = inForeground;
    }

    public static boolean isAppInForeground() {
        return appInForeground;
    }

    public static void handleCallInvite(Context context, String callerName, String callerId, String conversationId, String mode) {
        if (isBlank(callerId) || isBlank(conversationId)) return;
        ensureCallChannel(context);
        savePendingCall(context, callerName, callerId, conversationId, mode, false);
        if (IswiTelecomManager.reportIncomingCall(context, callerName, callerId, conversationId, mode)) {
            return;
        }
        wakeScreen(context);
        startIncomingAlert(context);
        showIncomingCallNotification(context, callerName, callerId, conversationId, mode);
    }

    public static void handleCallEnd(Context context, String conversationId) {
        cancelCallNotification(context);
        IswiConnectionService.endCall(conversationId);
        String pending = prefs(context).getString(KEY_PENDING_CALL, "");
        if (pending.contains(conversationId == null ? "" : conversationId)) {
            prefs(context).edit().remove(KEY_PENDING_CALL).apply();
        }
    }

    public static void acceptCall(Context context, Intent intent) {
        String callerName = value(intent, "callerName");
        String callerId = value(intent, "callerId");
        String conversationId = value(intent, "conversationId");
        String mode = value(intent, "mode");
        markCallAccepted(context, callerName, callerId, conversationId, mode);
        openMemosForCall(context, callerId, true);
    }

    public static void markCallAccepted(Context context, String callerName, String callerId, String conversationId, String mode) {
        savePendingCall(context, callerName, callerId, conversationId, mode, true);
        cancelCallNotification(context);
        IswiConnectionService.setCallActive(conversationId);
        relayCallDecision(context, "call-accept", callerId, conversationId);
    }

    public static void declineCall(Context context, Intent intent) {
        String callerId = value(intent, "callerId");
        String conversationId = value(intent, "conversationId");
        prefs(context).edit().remove(KEY_PENDING_CALL).apply();
        cancelCallNotification(context);
        IswiConnectionService.rejectCall(conversationId);
        relayCallDecision(context, "call-reject", callerId, conversationId);
    }

    public static void rejectCall(Context context, String callerName, String callerId, String conversationId, String mode) {
        prefs(context).edit().remove(KEY_PENDING_CALL).apply();
        cancelCallNotification(context);
        relayCallDecision(context, "call-reject", callerId, conversationId);
    }

    public static void openCall(Context context, Intent intent) {
        String callerName = value(intent, "callerName");
        String callerId = value(intent, "callerId");
        String conversationId = value(intent, "conversationId");
        String mode = value(intent, "mode");
        savePendingCall(context, callerName, callerId, conversationId, mode, false);
        openMemosForCall(context, callerId, true);
    }

    public static void cancelCallNotification(Context context) {
        stopIncomingAlert();
        NotificationManagerCompat.from(context).cancel(CALL_NOTIFICATION_ID);
    }

    public static void showIncomingCallUi(Context context, String callerName, String callerId, String conversationId, String mode) {
        if (isBlank(callerId) || isBlank(conversationId)) return;
        ensureCallChannel(context);
        savePendingCall(context, callerName, callerId, conversationId, mode, false);
        wakeScreen(context);
        startIncomingAlert(context);
        showIncomingCallNotification(context, callerName, callerId, conversationId, mode);
    }

    public static void stopIncomingAlert() {
        synchronized (ALERT_LOCK) {
            if (activeRingtone != null) {
                try {
                    activeRingtone.stop();
                } catch (Exception ignored) {
                    // ignore
                }
                activeRingtone = null;
            }
            if (activeVibrator != null) {
                try {
                    activeVibrator.cancel();
                } catch (Exception ignored) {
                    // ignore
                }
                activeVibrator = null;
            }
        }
    }

    public static Intent callIntent(Context context, String action, String callerName, String callerId, String conversationId, String mode) {
        Intent intent = new Intent(context, IswiCallActionReceiver.class);
        intent.setAction(action);
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerId", callerId);
        intent.putExtra("conversationId", conversationId);
        intent.putExtra("mode", normalizeMode(mode));
        return intent;
    }

    public static Intent appCallIntent(Context context, String callerName, String callerId, String conversationId, String mode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_CALL);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerId", callerId);
        intent.putExtra("conversationId", conversationId);
        intent.putExtra("mode", normalizeMode(mode));
        return intent;
    }

    public static Intent appAcceptCallIntent(Context context, String callerName, String callerId, String conversationId, String mode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_ACCEPT_CALL);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerId", callerId);
        intent.putExtra("conversationId", conversationId);
        intent.putExtra("mode", normalizeMode(mode));
        return intent;
    }

    public static Intent incomingCallUiIntent(Context context, String action, String callerName, String callerId, String conversationId, String mode) {
        Intent intent = new Intent(context, IswiIncomingCallActivity.class);
        intent.setAction(action);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerId", callerId);
        intent.putExtra("conversationId", conversationId);
        intent.putExtra("mode", normalizeMode(mode));
        return intent;
    }

    public static void openMemosForCall(Context context, String callerId, boolean accepted) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_CALL);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("callerId", callerId);
        intent.putExtra("accepted", accepted);
        context.startActivity(intent);
    }

    public static String buildMemosUrl(String callerId) {
        String encoded = Uri.encode(callerId == null ? "" : callerId);
        return "/memos?user=" + encoded + "&call=1";
    }

    private static void showIncomingCallNotification(Context context, String callerName, String callerId, String conversationId, String mode) {
        String title = "Incoming " + ("voice".equals(mode) ? "voice" : "video") + " call";
        String body = isBlank(callerName) ? "Someone is calling you." : callerName + " is calling you.";

        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            10,
            incomingCallUiIntent(context, ACTION_OPEN_CALL, callerName, callerId, conversationId, mode),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent fullScreenIntent = PendingIntent.getActivity(
            context,
            11,
            incomingCallUiIntent(context, ACTION_OPEN_CALL, callerName, callerId, conversationId, mode),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent acceptIntent = PendingIntent.getActivity(
            context,
            12,
            incomingCallUiIntent(context, ACTION_ACCEPT_CALL, callerName, callerId, conversationId, mode),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent declineIntent = PendingIntent.getBroadcast(
            context,
            13,
            callIntent(context, ACTION_DECLINE_CALL, callerName, callerId, conversationId, mode),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Person caller = new Person.Builder()
            .setName(isBlank(callerName) ? "Iswi-Linc caller" : callerName)
            .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, declineIntent, acceptIntent))
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent)
            .setFullScreenIntent(fullScreenIntent, true);

        try {
            NotificationManagerCompat.from(context).notify(CALL_NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Android 13+ may block notifications until the user grants permission.
        }
    }

    private static void startIncomingAlert(Context context) {
        synchronized (ALERT_LOCK) {
            stopIncomingAlert();

            Context appContext = context.getApplicationContext();
            try {
                Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (ringtoneUri == null) {
                    ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                activeRingtone = RingtoneManager.getRingtone(appContext, ringtoneUri);
                if (activeRingtone != null) {
                    if (Build.VERSION.SDK_INT >= 21) {
                        activeRingtone.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                    }
                    if (Build.VERSION.SDK_INT >= 28) {
                        activeRingtone.setLooping(true);
                    }
                    activeRingtone.play();
                }
            } catch (Exception ignored) {
                activeRingtone = null;
            }

            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    VibratorManager manager = (VibratorManager) appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    activeVibrator = manager == null ? null : manager.getDefaultVibrator();
                } else {
                    activeVibrator = (Vibrator) appContext.getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (activeVibrator != null && activeVibrator.hasVibrator()) {
                    long[] pattern = new long[] { 0, 900, 450, 900, 1200 };
                    if (Build.VERSION.SDK_INT >= 26) {
                        activeVibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                    } else {
                        activeVibrator.vibrate(pattern, 0);
                    }
                }
            } catch (Exception ignored) {
                activeVibrator = null;
            }
        }
    }

    private static void wakeScreen(Context context) {
        try {
            PowerManager powerManager = (PowerManager) context.getApplicationContext().getSystemService(Context.POWER_SERVICE);
            if (powerManager == null) return;
            PowerManager.WakeLock wakeLock = powerManager.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK |
                PowerManager.ACQUIRE_CAUSES_WAKEUP |
                PowerManager.ON_AFTER_RELEASE,
                "Iswi:IncomingCallWakeLock"
            );
            wakeLock.acquire(5000);
        } catch (Exception ignored) {
            // Full-screen notification and activity flags are still attempted.
        }
    }

    private static void savePendingCall(Context context, String callerName, String callerId, String conversationId, String mode, boolean accepted) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("callerName", callerName == null ? "" : callerName);
            payload.put("fromUserId", callerId == null ? "" : callerId);
            payload.put("conversationId", conversationId == null ? "" : conversationId);
            payload.put("mode", normalizeMode(mode));
            payload.put("createdAt", String.valueOf(System.currentTimeMillis()));
            payload.put("accepted", accepted);
            prefs(context).edit().putString(KEY_PENDING_CALL, payload.toString()).apply();
        } catch (Exception ignored) {
            // ignore malformed native payloads
        }
    }

    private static void relayCallDecision(Context context, String route, String callerId, String conversationId) {
        String authToken = prefs(context).getString(KEY_AUTH_TOKEN, "");
        String apiUrl = prefs(context).getString(KEY_API_URL, "");
        if (isBlank(authToken) || isBlank(apiUrl) || isBlank(callerId) || isBlank(conversationId)) return;

        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL(apiUrl.replaceAll("/+$", "") + "/memos/" + route);
                byte[] body = ("{\"callerId\":\"" + escape(callerId) + "\",\"conversationId\":\"" + escape(conversationId) + "\"}")
                    .getBytes(StandardCharsets.UTF_8);
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("POST");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(8000);
                connection.setDoOutput(true);
                connection.setRequestProperty("Authorization", "Bearer " + authToken);
                connection.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = connection.getOutputStream()) {
                    os.write(body);
                }
                connection.getResponseCode();
            } catch (Exception ignored) {
                // The web app retries call:accept after it opens; decline is best-effort.
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    private static void ensureCallChannel(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(CHANNEL_CALLS) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_CALLS,
            "Incoming calls",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Incoming Iswi-Linc call alerts");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        channel.setSound(null, attrs);
        channel.setVibrationPattern(new long[] { 0, 900, 450, 900, 1200 });
        manager.createNotificationChannel(channel);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static String value(Intent intent, String key) {
        return intent == null ? "" : String.valueOf(intent.getStringExtra(key) == null ? "" : intent.getStringExtra(key));
    }

    private static String normalizeMode(String mode) {
        return "voice".equals(mode) ? "voice" : "video";
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private static String escape(String value) {
        return value == null ? "" : value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
