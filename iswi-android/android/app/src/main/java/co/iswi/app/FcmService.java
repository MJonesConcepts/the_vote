package co.iswi.app;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class FcmService extends FirebaseMessagingService {

    static final String TAG = "IswiFcm";

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        Log.d(TAG, "FCM token refreshed");
        getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
            .edit().putString("fcm_token", token).apply();
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        Log.d(TAG, "FCM data: " + data);

        String event = data.get("event");

        if ("call:end".equals(event) || "call:reject".equals(event)) {
            startService(new Intent(this, IswiConnectionService.class)
                .setAction(IswiConnectionService.ACTION_STOP));
            sendBroadcast(new Intent("co.iswi.app.CALL_ENDED_NATIVE"));
            return;
        }

        if (!"call:invite".equals(event)) return;

        // If app is in the foreground the web socket handles the call UI
        if (isAppInForeground()) {
            Log.d(TAG, "App foreground — skipping native call UI");
            return;
        }

        String callerName     = getOrDefault(data, "callerName",     "Unknown");
        String callerId       = getOrDefault(data, "callerId",       "");
        String conversationId = getOrDefault(data, "conversationId", "");
        String mode           = getOrDefault(data, "mode",           "voice");

        // Persist for retry in IswiApplication.retryPendingCall()
        getSharedPreferences("iswi_prefs", MODE_PRIVATE).edit()
            .putString("pending_call_name", callerName)
            .putString("pending_call_id",   callerId)
            .putString("pending_call_cid",  conversationId)
            .putString("pending_call_mode", mode)
            .putLong("pending_call_time",   System.currentTimeMillis())
            .commit();

        // Signal web app to release audio before Telecom takes over
        sendBroadcast(new Intent("co.iswi.app.PAUSE_WEBRTC_FOR_CALL"));

        startService(new Intent(this, IswiConnectionService.class)
            .putExtra("callerName",     callerName)
            .putExtra("callerId",       callerId)
            .putExtra("conversationId", conversationId)
            .putExtra("mode",           mode));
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
