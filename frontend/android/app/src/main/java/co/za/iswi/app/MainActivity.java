package co.iswi.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean nativeBridgeInstalled = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IswiZkidPlugin.class);
        super.onCreate(savedInstanceState);
        installNativeBridge();
        handleCallIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallIntent(intent);
    }

    @Override
    public void onStart() {
        super.onStart();
        installNativeBridge();
    }

    private void installNativeBridge() {
        if (nativeBridgeInstalled) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.addJavascriptInterface(new IswiNativeBridge(this), "__iswiNative");
        nativeBridgeInstalled = true;
    }

    private void handleCallIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!IswiCallForegroundService.ACTION_ACCEPT.equals(action) && !IswiCallForegroundService.ACTION_OPEN.equals(action)) {
            return;
        }
        IswiLockScreen.prepareForCall(this);

        IswiCallPayload payload = IswiCallPayload.fromIntent(intent);
        if (payload == null) return;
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
