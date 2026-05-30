package co.za.iswi.telecomtest;

import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class InCallActivity extends BaseCallActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        TextView title = new TextView(this);
        title.setText("Native call active");
        title.setTextSize(26);
        title.setGravity(Gravity.CENTER);

        TextView subtitle = new TextView(this);
        subtitle.setText("No WebView, Capacitor, LiveKit, or auth is running.");
        subtitle.setTextSize(16);
        subtitle.setGravity(Gravity.CENTER);

        Button mute = new Button(this);
        mute.setText("Mute");

        Button speaker = new Button(this);
        speaker.setText("Speaker");

        Button end = new Button(this);
        end.setText("End");
        end.setOnClickListener(view -> endCall());

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);
        actions.addView(mute);
        actions.addView(speaker);
        actions.addView(end);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(40, 40, 40, 40);
        root.addView(title);
        root.addView(subtitle);
        root.addView(actions);
        setContentView(root);
    }

    private void endCall() {
        TestConnection connection = CallState.getCurrentConnection();
        if (connection != null) {
            connection.disconnectFromUi();
        }
        finish();
    }
}

