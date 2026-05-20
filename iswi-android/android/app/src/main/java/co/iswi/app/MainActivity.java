package co.iswi.app;

import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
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

    // Pending call data stored natively, injected into sessionStorage once memos page loads
    private volatile String pendingCallPayload = null;

    private static final int MEDIA_PERM_REQUEST  = 100;
    private static final int NOTIF_PERM_REQUEST  = 101;
    private static final String[] MEDIA_PERMISSIONS = {
        android.Manifest.permission.RECORD_AUDIO,
        android.Manifest.permission.CAMERA,
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register back handler BEFORE super.onCreate() so it fires before
        // Capacitor's handler on all Android versions including 12+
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

        // Expose FCM token and pending call data via a persistent JavascriptInterface.
        // Unlike sessionStorage, this survives client-side navigation in Next.js.
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public String getFcmToken() {
                return getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getString("fcm_token", "");
            }

            @android.webkit.JavascriptInterface
            public String getPendingCall() {
                String payload = pendingCallPayload;
                pendingCallPayload = null; // consume once
                return payload != null ? payload : "";
            }
        }, "__iswiNative");

        // After each page load, read the auth token from localStorage and POST
        // the FCM token to the backend directly from native code — no VPS
        // deployment required.
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void onAuthToken(String authToken) {
                if (authToken == null || authToken.isEmpty()) return;
                // Persist auth token so CallActionReceiver can use it natively
                getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .edit().putString("auth_token", authToken).apply();
                String fcmToken = getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getString("fcm_token", "");
                if (fcmToken.isEmpty()) return;
                Log.e("ISWI", "Registering FCM token with backend...");
                java.util.concurrent.Executors.newSingleThreadExecutor().execute(() -> {
                    try {
                        java.net.URL url = new java.net.URL("https://api.iswi.co.za/api/v1/users/me/fcm-token");
                        java.net.HttpURLConnection conn = (java.net.HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("PUT");
                        conn.setRequestProperty("Content-Type", "application/json");
                        conn.setRequestProperty("Authorization", "Bearer " + authToken);
                        conn.setDoOutput(true);
                        String body = "{\"token\":\"" + fcmToken + "\"}";
                        conn.getOutputStream().write(body.getBytes("UTF-8"));
                        int code = conn.getResponseCode();
                        Log.e("ISWI", "FCM register response: " + code);
                        conn.disconnect();
                    } catch (Exception e) {
                        Log.e("ISWI", "FCM register failed: " + e.getMessage());
                    }
                });
            }
        }, "__iswiCallback");

        // Override WebChromeClient to grant getUserMedia / camera / mic requests
        // from the web content — same as Electron's setPermissionRequestHandler.
        getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // Ensure OS-level permissions are granted, then allow web content access
                ensureMediaPermissions();
                request.grant(request.getResources());
            }
        });

        // Proactively fetch the FCM token — onNewToken() only fires once on
        // first install, so we always fetch it explicitly to keep it fresh.
        Log.e("ISWI", "MainActivity.onCreate");

        // Token is fetched by IswiApplication on a background thread.
        // Inject whatever is already stored so the web app can register it.
        String storedToken = getSharedPreferences("iswi_prefs", MODE_PRIVATE)
            .getString("fcm_token", "");
        Log.e("ISWI", "Stored FCM token: " + (storedToken.isEmpty() ? "(none yet)" : storedToken.substring(0, Math.min(20, storedToken.length())) + "..."));

        // Also listen for the background fetch completing and inject when done
        FirebaseMessaging.getInstance().getToken()
            .addOnCompleteListener(java.util.concurrent.Executors.newSingleThreadExecutor(), task -> {
                if (!task.isSuccessful()) {
                    Log.e("ISWI", "FCM token fetch FAILED: " + task.getException());
                    return;
                }
                String token = task.getResult();
                Log.e("ISWI", "FCM token: " + token);
                getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .edit().putString("fcm_token", token).apply();
                // Inject into WebView so AndroidBridge can register it with the backend
                getBridge().getWebView().post(() ->
                    getBridge().getWebView().evaluateJavascript(
                        "window.__iswiFcmToken = '" + token + "';" +
                        "window.dispatchEvent(new Event('iswi:fcm-token-ready'));",
                        null));
            });

        // After each page load: register FCM token + store auth token + inject pending call
        getBridge().getWebView().setWebViewClient(new android.webkit.WebViewClient() {
            @Override
            public void onPageFinished(android.webkit.WebView view, String url) {
                super.onPageFinished(view, url);

                // FCM token registration + persist auth token for native use
                view.evaluateJavascript(
                    "(function(){ var t = localStorage.getItem('accessToken');" +
                    " if(t && window.__iswiCallback) window.__iswiCallback.onAuthToken(t); })()",
                    null);

                // Inject pending call into sessionStorage once the memos page is ready
                if (pendingCallPayload != null && url != null && url.contains("/memos")) {
                    String safe = pendingCallPayload
                        .replace("\\", "\\\\").replace("'", "\\'");
                    view.evaluateJavascript(
                        "sessionStorage.setItem('iswi_pending_call','" + safe + "');", null);
                    Log.d(FcmService.TAG, "Injected iswi_pending_call into memos page");
                    pendingCallPayload = null;
                }
            }
        });

        // Request mic/camera upfront so the OS prompt appears on first launch,
        // not mid-call when the user is already in LiveKit.
        ensureMediaPermissions();

        // Android 13+ requires POST_NOTIFICATIONS at runtime.
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this,
                    android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this,
                    new String[]{ android.Manifest.permission.POST_NOTIFICATIONS },
                    NOTIF_PERM_REQUEST);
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
        if (requestCode == MEDIA_PERM_REQUEST) {
            for (int i = 0; i < permissions.length; i++) {
                Log.d(FcmService.TAG, "Permission " + permissions[i] + ": " +
                    (grantResults[i] == PackageManager.PERMISSION_GRANTED ? "granted" : "denied"));
            }
        }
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

        Log.d(FcmService.TAG, "handleCallIntent cid=" + conversationId + " uid=" + callerId);

        // Only stop ring and dismiss notification when the user has explicitly
        // accepted. For the full-screen lock-screen intent (INCOMING_CALL) keep
        // them active until the user interacts with the in-app card.
        if (ACTION_ACCEPT_CALL.equals(action)) {
            startService(new Intent(this, RingService.class).setAction(RingService.ACTION_STOP));
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE))
                .cancel(FcmService.CALL_NOTIF_ID);
        }

        final String safeMode = mode != null ? mode : "voice";

        // Store payload — onPageFinished will inject it once the memos page loads.
        // accepted=true  → auto-connect (user tapped Answer in notification)
        // accepted=false → show in-app Accept/Decline card (full-screen intent on lock screen)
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
            Log.e(FcmService.TAG, "handleCallIntent JSON failed", e);
            return;
        }

        try {
            String url = "https://home.iswi.co.za/memos?user=" +
                java.net.URLEncoder.encode(callerId, "UTF-8") + "&call=1";
            getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(url));
        } catch (Exception e) {
            Log.e(FcmService.TAG, "handleCallIntent loadUrl failed", e);
        }
    }
}
