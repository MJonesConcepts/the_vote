package co.iswi.app;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.PermissionRequest;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    static final String ACTION_INCOMING_CALL = "co.iswi.app.INCOMING_CALL";
    static final String ACTION_ACCEPT_CALL   = "co.iswi.app.ACCEPT_CALL";

    private volatile String pendingCallPayload = null;

    private static final int MEDIA_PERM_REQUEST = 100;
    private static final int NOTIF_PERM_REQUEST = 101;
    private static final String[] MEDIA_PERMISSIONS = {
        android.Manifest.permission.RECORD_AUDIO,
        android.Manifest.permission.CAMERA,
    };

    // Forwards native incoming call signal to JS so the web app can stop WebRTC
    private final android.content.BroadcastReceiver pauseWebRtcReceiver =
            new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(android.content.Context ctx, android.content.Intent i) {
            android.webkit.WebView wv = getBridge().getWebView();
            if (wv != null) {
                wv.post(() -> wv.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('iswi:incoming-call-native'));", null));
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                android.webkit.WebView webView = getBridge().getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });

        registerPlugin(IswiPlugin.class);
        super.onCreate(savedInstanceState);

        // Register receiver to tell JS to pause WebRTC when native call starts
        android.content.IntentFilter pauseFilter =
            new android.content.IntentFilter("co.iswi.app.PAUSE_WEBRTC_FOR_CALL");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(pauseWebRtcReceiver, pauseFilter, RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(pauseWebRtcReceiver, pauseFilter);
        }

        // Expose FCM token and pending call data to the web app
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public String getFcmToken() {
                return getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getString("fcm_token", "");
            }

            @android.webkit.JavascriptInterface
            public String getPendingCall() {
                String payload = pendingCallPayload;
                pendingCallPayload = null;
                return payload != null ? payload : "";
            }

            @android.webkit.JavascriptInterface
            public void endCall() {
                startService(new android.content.Intent(MainActivity.this, IswiConnectionService.class)
                    .setAction(IswiConnectionService.ACTION_END));
            }
        }, "__iswiNative");

        // Auth token registration
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void onAuthToken(String authToken) {
                if (authToken == null || authToken.isEmpty()) return;
                getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .edit().putString("auth_token", authToken).apply();
                String fcmToken = getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getString("fcm_token", "");
                if (fcmToken.isEmpty()) return;
                java.util.concurrent.Executors.newSingleThreadExecutor().execute(() -> {
                    try {
                        java.net.URL url = new java.net.URL("https://api.iswi.co.za/api/v1/users/me/fcm-token");
                        java.net.HttpURLConnection conn = (java.net.HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("PUT");
                        conn.setRequestProperty("Content-Type", "application/json");
                        conn.setRequestProperty("Authorization", "Bearer " + authToken);
                        conn.setDoOutput(true);
                        conn.getOutputStream().write(("{\"token\":\"" + fcmToken + "\"}").getBytes("UTF-8"));
                        conn.getResponseCode();
                        conn.disconnect();
                    } catch (Exception e) {
                        Log.e("ISWI", "FCM register failed: " + e.getMessage());
                    }
                });
            }
        }, "__iswiCallback");

        // Grant getUserMedia / camera / mic requests from WebView
        getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                ensureMediaPermissions();
                request.grant(request.getResources());
            }
        });

        // FCM token
        FirebaseMessaging.getInstance().getToken()
            .addOnCompleteListener(java.util.concurrent.Executors.newSingleThreadExecutor(), task -> {
                if (!task.isSuccessful()) return;
                String token = task.getResult();
                getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .edit().putString("fcm_token", token).apply();
                getBridge().getWebView().post(() ->
                    getBridge().getWebView().evaluateJavascript(
                        "window.__iswiFcmToken = '" + token + "';" +
                        "window.dispatchEvent(new Event('iswi:fcm-token-ready'));", null));
            });

        // Page load handler
        getBridge().getWebView().setWebViewClient(new android.webkit.WebViewClient() {
            @Override
            public void onPageFinished(android.webkit.WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(
                    "(function(){ var t = localStorage.getItem('accessToken');" +
                    " if(t && window.__iswiCallback) window.__iswiCallback.onAuthToken(t); })()", null);

                if (pendingCallPayload != null && url != null && url.contains("/memos")) {
                    String safe = pendingCallPayload.replace("\\", "\\\\").replace("'", "\\'");
                    view.evaluateJavascript(
                        "sessionStorage.setItem('iswi_pending_call','" + safe + "');", null);
                    pendingCallPayload = null;
                }
            }
        });

        ensureMediaPermissions();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this,
                    android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this,
                    new String[]{ android.Manifest.permission.POST_NOTIFICATIONS }, NOTIF_PERM_REQUEST);
            }
        }

        if (Build.VERSION.SDK_INT >= 34) {
            android.app.NotificationManager nm =
                (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null && !nm.canUseFullScreenIntent()) {
                boolean prompted = getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getBoolean("fullscreen_intent_prompted", false);
                if (!prompted) {
                    getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                        .edit().putBoolean("fullscreen_intent_prompted", true).apply();
                    new android.app.AlertDialog.Builder(this)
                        .setTitle("Enable full-screen call notifications")
                        .setMessage("To show incoming calls on your lock screen, " +
                            "Iswi needs permission to display over other apps.")
                        .setPositiveButton("Enable", (d, w) -> startActivity(new Intent(
                            android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                            android.net.Uri.parse("package:" + getPackageName()))))
                        .setNegativeButton("Not now", null)
                        .show();
                }
            }
        }

        handleCallIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallIntent(intent);
    }

    @Override
    public void onDestroy() {
        try { unregisterReceiver(pauseWebRtcReceiver); } catch (Exception ignored) {}
        super.onDestroy();
    }

    private void ensureMediaPermissions() {
        boolean allGranted = true;
        for (String p : MEDIA_PERMISSIONS) {
            if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {
                allGranted = false;
                break;
            }
        }
        if (!allGranted) {
            ActivityCompat.requestPermissions(this, MEDIA_PERMISSIONS, MEDIA_PERM_REQUEST);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions,
                                           @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    private void handleCallIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!ACTION_ACCEPT_CALL.equals(action) && !ACTION_INCOMING_CALL.equals(action)) return;

        String conversationId = intent.getStringExtra("conversationId");
        String callerId       = intent.getStringExtra("callerId");
        String callerName     = intent.getStringExtra("callerName");
        String mode           = intent.getStringExtra("mode");
        if (conversationId == null || callerId == null) return;

        if (ACTION_ACCEPT_CALL.equals(action)) {
            startService(new Intent(this, IswiConnectionService.class)
                .setAction(IswiConnectionService.ACTION_ANSWER));
            android.app.NotificationManager nm =
                (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(IswiConnectionService.NOTIF_ID);
        }

        final String safeMode = mode != null ? mode : "voice";
        final boolean accepted = ACTION_ACCEPT_CALL.equals(action);
        try {
            JSONObject p = new JSONObject();
            p.put("conversationId", conversationId);
            p.put("fromUserId",     callerId);
            p.put("mode",           safeMode);
            p.put("createdAt",      new java.util.Date().toInstant().toString());
            p.put("accepted",       accepted);
            pendingCallPayload = p.toString();
        } catch (Exception e) {
            Log.e("ISWI", "handleCallIntent JSON failed", e);
            return;
        }

        try {
            String url = "https://home.iswi.co.za/memos?user=" +
                java.net.URLEncoder.encode(callerId, "UTF-8") + "&call=1";
            getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(url));
        } catch (Exception e) {
            Log.e("ISWI", "handleCallIntent loadUrl failed", e);
        }
    }
}
