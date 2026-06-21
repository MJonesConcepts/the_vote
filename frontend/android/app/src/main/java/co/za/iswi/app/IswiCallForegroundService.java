package co.iswi_linc.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class IswiCallForegroundService extends Service {
    static final String ACTION_INCOMING = "co.iswi_linc.app.call.INCOMING";
    static final String ACTION_ACCEPT = "co.iswi_linc.app.call.ACCEPT";
    static final String ACTION_DECLINE = "co.iswi_linc.app.call.DECLINE";
    static final String ACTION_END = "co.iswi_linc.app.call.END";
    static final String ACTION_OPEN = "co.iswi_linc.app.call.OPEN";

    static final String CHANNEL_CALLS = "iswi_call_service_v1";
    private static final int CALL_NOTIFICATION_ID = 8401;
    private static final Object ALERT_LOCK = new Object();

    private static Ringtone activeRingtone = null;
    private static Vibrator activeVibrator = null;
    private IswiCallPayload activePayload = null;

    static void startIncoming(Context context, IswiCallPayload payload) {
        if (payload == null) return;
        Intent intent = new Intent(context, IswiCallForegroundService.class);
        intent.setAction(ACTION_INCOMING);
        payload.putInto(intent);
        ContextCompat.startForegroundService(context.getApplicationContext(), intent);
    }

    static void endIncoming(Context context, String conversationId) {
        Intent intent = new Intent(context, IswiCallForegroundService.class);
        intent.setAction(ACTION_END);
        intent.putExtra("conversationId", conversationId == null ? "" : conversationId);
        try {
            context.getApplicationContext().startService(intent);
        } catch (Exception ignored) {
            // If no call service is alive, there is nothing to end.
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? "" : intent.getAction();
        if (ACTION_INCOMING.equals(action)) {
            IswiCallPayload payload = IswiCallPayload.fromIntent(intent);
            if (payload == null) {
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            handleIncoming(payload);
            return START_STICKY;
        }
        if (ACTION_ACCEPT.equals(action)) {
            handleAccept(IswiCallPayload.fromIntent(intent));
            return START_NOT_STICKY;
        }
        if (ACTION_DECLINE.equals(action)) {
            handleDecline(IswiCallPayload.fromIntent(intent));
            return START_NOT_STICKY;
        }
        if (ACTION_END.equals(action)) {
            handleEnd();
            return START_NOT_STICKY;
        }
        if (ACTION_OPEN.equals(action)) {
            openIncomingActivity(IswiCallPayload.fromIntent(intent));
            return START_STICKY;
        }
        stopSelf(startId);
        return START_NOT_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void handleIncoming(IswiCallPayload payload) {
        activePayload = payload;
        IswiCallStore.saveActiveCall(this, payload);
        ensureCallChannel();
        Notification notification = buildIncomingNotification(payload);
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(CALL_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL);
        } else {
            startForeground(CALL_NOTIFICATION_ID, notification);
        }
        startIncomingAlert();
        if (Build.VERSION.SDK_INT >= 26 && Build.VERSION.SDK_INT <= 29) {
            IswiTelecomIncomingCallLauncher.launch(this, payload);
        }
    }

    private void handleAccept(IswiCallPayload payload) {
        IswiCallPayload resolved = payload == null ? activePayload : payload;
        if (resolved != null) {
            IswiCallPayload accepted = resolved.withAccepted(true);
            IswiTelecomConnection connection = IswiTelecomCallState.getCurrentConnection();
            if (connection != null) connection.answerFromUi();
            IswiCallStore.savePendingCall(this, accepted);
            relayCallDecision("call-accept", accepted);
            openMemos(accepted);
        }
        stopCallPresentation();
    }

    private void handleDecline(IswiCallPayload payload) {
        IswiCallPayload resolved = payload == null ? activePayload : payload;
        if (resolved != null) {
            IswiTelecomConnection connection = IswiTelecomCallState.getCurrentConnection();
            if (connection != null) connection.rejectFromUi();
            relayCallDecision("call-reject", resolved);
        }
        stopCallPresentation();
    }

    private void handleEnd() {
        stopCallPresentation();
    }

    private Notification buildIncomingNotification(IswiCallPayload payload) {
        String title = "Incoming " + ("voice".equals(payload.mode) ? "voice" : "video") + " call";
        String body = payload.callerName.isEmpty()
            ? "Someone is calling you."
            : payload.callerName + " is calling you.";

        PendingIntent contentIntent = PendingIntent.getService(
            this,
            10,
            payload.putInto(new Intent(this, IswiCallForegroundService.class).setAction(ACTION_OPEN)),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent fullScreenIntent = PendingIntent.getActivity(
            this,
            11,
            payload.putInto(new Intent(this, IswiIncomingCallActivity.class).setAction(ACTION_OPEN)),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent acceptIntent = PendingIntent.getActivity(
            this,
            12,
            payload.putInto(new Intent(this, IswiIncomingCallActivity.class).setAction(ACTION_ACCEPT)),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent declineIntent = PendingIntent.getService(
            this,
            13,
            payload.putInto(new Intent(this, IswiCallForegroundService.class).setAction(ACTION_DECLINE)),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Person caller = new Person.Builder()
            .setName(payload.callerName.isEmpty() ? "Iswi-Linc caller" : payload.callerName)
            .build();

        return new NotificationCompat.Builder(this, CHANNEL_CALLS)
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
            .setFullScreenIntent(fullScreenIntent, true)
            .build();
    }

    private void openIncomingActivity(IswiCallPayload payload) {
        if (payload == null) return;
        Intent intent = new Intent(this, IswiIncomingCallActivity.class);
        intent.setAction(ACTION_OPEN);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        payload.putInto(intent);
        startActivity(intent);
    }

    private void openMemos(IswiCallPayload payload) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(ACTION_ACCEPT);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        payload.withAccepted(true).putInto(intent);
        startActivity(intent);
    }

    private void ensureCallChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(CHANNEL_CALLS) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_CALLS,
            "Incoming calls",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Incoming Iswi-Linc call alerts");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        channel.setSound(null, new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build());
        channel.setVibrationPattern(new long[] { 0, 900, 450, 900, 1200 });
        manager.createNotificationChannel(channel);
    }

    private void startIncomingAlert() {
        synchronized (ALERT_LOCK) {
            stopIncomingAlert();
            try {
                Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (ringtoneUri == null) {
                    ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                activeRingtone = RingtoneManager.getRingtone(getApplicationContext(), ringtoneUri);
                if (activeRingtone != null) {
                    if (Build.VERSION.SDK_INT >= 21) {
                        activeRingtone.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                    }
                    if (Build.VERSION.SDK_INT >= 28) activeRingtone.setLooping(true);
                    activeRingtone.play();
                }
            } catch (Exception ignored) {
                activeRingtone = null;
            }

            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    VibratorManager manager = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    activeVibrator = manager == null ? null : manager.getDefaultVibrator();
                } else {
                    activeVibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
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

    private static void stopIncomingAlert() {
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

    private void stopCallPresentation() {
        stopIncomingAlert();
        IswiCallStore.clearActiveCall(this);
        NotificationManagerCompat.from(this).cancel(CALL_NOTIFICATION_ID);
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void relayCallDecision(String route, IswiCallPayload payload) {
        String authToken = IswiCallStore.prefs(this).getString(IswiCallStore.KEY_AUTH_TOKEN, "");
        String apiUrl = IswiCallStore.prefs(this).getString(IswiCallStore.KEY_API_URL, "");
        if (authToken.isEmpty() || apiUrl.isEmpty() || payload == null) return;

        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL(apiUrl.replaceAll("/+$", "") + "/memos/" + route);
                byte[] body = ("{\"callerId\":\"" + escape(payload.callerId) + "\",\"conversationId\":\""
                    + escape(payload.conversationId) + "\"}").getBytes(StandardCharsets.UTF_8);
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
                // Memos retries accept after open; reject is best-effort.
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    private static String escape(String value) {
        return value == null ? "" : value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
