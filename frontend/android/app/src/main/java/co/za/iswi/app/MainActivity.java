package co.za.iswi.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IswiZkidPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
