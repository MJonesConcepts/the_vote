package co.iswi.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IswiZkidPlugin.class);
        super.onCreate(savedInstanceState);
        installNativeBridge();
        IswiTelecomManager.registerPhoneAccount(this);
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
        IswiCallManager.setAppInForeground(true);
    }

    @Override
    public void onStop() {
        super.onStop();
        IswiCallManager.setAppInForeground(false);
    }

    private void installNativeBridge() {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.addJavascriptInterface(new IswiNativeBridge(this), "__iswiNative");
    }

    private void handleCallIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!IswiCallManager.ACTION_OPEN_CALL.equals(action) && !IswiCallManager.ACTION_ACCEPT_CALL.equals(action)) return;

        String callerId = intent.getStringExtra("callerId");
        if (IswiCallManager.ACTION_ACCEPT_CALL.equals(action)) {
            IswiCallManager.markCallAccepted(
                this,
                intent.getStringExtra("callerName"),
                callerId,
                intent.getStringExtra("conversationId"),
                intent.getStringExtra("mode")
            );
        }

        String target = IswiCallManager.buildMemosUrl(callerId);
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('iswi:incoming-call-native'));"
                + "window.location.href='" + target.replace("'", "%27") + "';",
            null
        ));
    }
}
