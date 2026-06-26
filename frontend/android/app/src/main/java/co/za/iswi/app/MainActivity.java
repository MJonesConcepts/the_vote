package co.iswi_linc.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static final String ACTION_OPEN_NOTIFICATIONS = "co.iswi_linc.app.login_approval.OPEN_NOTIFICATIONS";
    private static final String TAG = "IswiCall";
    private boolean nativeBridgeInstalled = false;
    private boolean webDeliveryCacheCleared = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        prepareLockScreenIfCallIntent(getIntent());
        registerPlugin(IswiZkidPlugin.class);
        super.onCreate(savedInstanceState);
        installNativeBridge();
        configureMediaCapture();
        clearWebDeliveryCache();
        handleCallIntent(getIntent());
        handleLoginApprovalIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        prepareLockScreenIfCallIntent(intent);
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallIntent(intent);
        handleLoginApprovalIntent(intent);
    }

    @Override
    public void onStart() {
        super.onStart();
        installNativeBridge();
        configureMediaCapture();
    }

    private void configureMediaCapture() {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
    }

    private void clearWebDeliveryCache() {
        if (webDeliveryCacheCleared) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webDeliveryCacheCleared = true;
        webView.clearCache(true);
    }
    private void installNativeBridge() {
        if (nativeBridgeInstalled) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.addJavascriptInterface(new IswiNativeBridge(this), "__iswiNative");
        nativeBridgeInstalled = true;
    }

    private void prepareLockScreenIfCallIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(action) || IswiCallForegroundService.ACTION_OPEN.equals(action)) {
            Log.i(TAG, "Preparing MainActivity for lock-screen call handoff action=" + action);
            IswiLockScreen.prepareForCall(this);
        }
    }

    private void handleLoginApprovalIntent(Intent intent) {
        if (intent == null || !ACTION_OPEN_NOTIFICATIONS.equals(intent.getAction())) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
            "try { window.location.href='/notifications'; } catch (e) { location.href='/notifications'; }",
            null
        ));
    }

    private void handleCallIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!IswiCallForegroundService.ACTION_ACCEPT.equals(action) && !IswiCallForegroundService.ACTION_OPEN.equals(action)) {
            return;
        }
        Log.i(TAG, "Handling call intent in MainActivity action=" + action);

        IswiCallPayload payload = IswiCallPayload.fromIntent(intent);
        if (payload == null) {
            Log.w(TAG, "Call intent missing payload");
            return;
        }
        IswiCallPayload accepted = payload.withAccepted(true);
        IswiCallStore.savePendingCall(this, accepted);

        String callerId = Uri.encode(accepted.callerId);
        String script =
            "try {"
                + "sessionStorage.setItem('iswi_pending_call'," + quote(accepted.toJson()) + ");"
                + "window.dispatchEvent(new CustomEvent('iswi:native-call-accepted'));"
                + "window.location.href='/memos?user=" + callerId + "&call=1';"
                + "} catch (e) { window.location.href='/memos?user=" + callerId + "&call=1'; }";

        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    private static String quote(String value) {
        String escaped = value == null ? "" : value
            .replace("\\", "\\\\")
            .replace("'", "\\'")
            .replace("\n", "\\n")
            .replace("\r", "\\r");
        return "'" + escaped + "'";
    }
}
