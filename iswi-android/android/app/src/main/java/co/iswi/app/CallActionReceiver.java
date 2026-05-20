package co.iswi.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class CallActionReceiver extends BroadcastReceiver {

    static final String ACTION_ANSWER  = "co.iswi.app.ANSWER_CALL";
    static final String ACTION_DECLINE = "co.iswi.app.DECLINE_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action         = intent.getAction();
        String conversationId = intent.getStringExtra("conversationId");
        String callerId       = intent.getStringExtra("callerId");
        String callerName     = intent.getStringExtra("callerName");
        String mode           = intent.getStringExtra("mode");

        // Stop ringtone and dismiss notification
        context.startService(new Intent(context, RingService.class)
            .setAction(RingService.ACTION_STOP));
        NotificationManager nm =
            (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(FcmService.CALL_NOTIF_ID);

        if (ACTION_ANSWER.equals(action)) {
            Log.d(FcmService.TAG, "Call answered: " + conversationId);

            // Notify backend directly so it emits call:accept to the caller —
            // stops their ringtone without depending on the web app socket.
            final String authToken = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                .getString("auth_token", "");
            final String cid = conversationId;
            final String uid = callerId;
            if (!authToken.isEmpty() && cid != null && uid != null) {
                new Thread(() -> {
                    try {
                        java.net.URL url = new java.net.URL(
                            "https://api.iswi.co.za/api/v1/messaging/call-accept");
                        java.net.HttpURLConnection c = (java.net.HttpURLConnection) url.openConnection();
                        c.setRequestMethod("POST");
                        c.setRequestProperty("Content-Type", "application/json");
                        c.setRequestProperty("Authorization", "Bearer " + authToken);
                        c.setDoOutput(true);
                        String body = "{\"conversationId\":\"" + cid +
                            "\",\"callerId\":\"" + uid + "\"}";
                        c.getOutputStream().write(body.getBytes("UTF-8"));
                        Log.d(FcmService.TAG, "call-accept HTTP: " + c.getResponseCode());
                        c.disconnect();
                    } catch (Exception e) {
                        Log.e(FcmService.TAG, "call-accept HTTP failed: " + e.getMessage());
                    }
                }).start();
            }

            Intent launch = new Intent(context, MainActivity.class)
                .setAction(MainActivity.ACTION_ACCEPT_CALL)
                .putExtra("conversationId", conversationId)
                .putExtra("callerId",       callerId)
                .putExtra("callerName",     callerName)
                .putExtra("mode",           mode)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            context.startActivity(launch);

        } else if (ACTION_DECLINE.equals(action)) {
            Log.d(FcmService.TAG, "Call declined: " + conversationId);

            // Notify backend directly so caller stops ringing immediately
            final String authToken = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                .getString("auth_token", "");
            final String cid = conversationId;
            final String uid = callerId;
            if (cid != null && uid != null) {
                new Thread(() -> {
                    // Retry up to 5s waiting for auth token if app was killed
                    String token = authToken;
                    for (int i = 0; i < 5 && token.isEmpty(); i++) {
                        try { Thread.sleep(1000); } catch (InterruptedException ignored) {}
                        token = context.getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
                            .getString("auth_token", "");
                    }
                    if (token.isEmpty()) {
                        Log.w(FcmService.TAG, "call-reject: no auth token after retries");
                        return;
                    }
                    try {
                        java.net.URL url = new java.net.URL(
                            "https://api.iswi.co.za/api/v1/messaging/call-reject");
                        java.net.HttpURLConnection c = (java.net.HttpURLConnection) url.openConnection();
                        c.setRequestMethod("POST");
                        c.setRequestProperty("Content-Type", "application/json");
                        c.setRequestProperty("Authorization", "Bearer " + token);
                        c.setDoOutput(true);
                        String body = "{\"conversationId\":\"" + cid +
                            "\",\"callerId\":\"" + uid + "\"}";
                        c.getOutputStream().write(body.getBytes("UTF-8"));
                        Log.d(FcmService.TAG, "call-reject HTTP: " + c.getResponseCode());
                        c.disconnect();
                    } catch (Exception e) {
                        Log.e(FcmService.TAG, "call-reject HTTP failed: " + e.getMessage());
                    }
                }).start();
            }
        }
    }
}
