package co.iswi.app;

import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IswiZkidPlugin.class);
        super.onCreate(savedInstanceState);
        installNativeBridge();
    }

    private void installNativeBridge() {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.addJavascriptInterface(new IswiNativeBridge(this), "__iswiNative");
    }
}
