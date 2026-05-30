package co.za.iswi.telecomtest;

import android.app.KeyguardManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class IncomingCallActivity extends BaseCallActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showOverLockScreen();

        String callerName = getIntent().getStringExtra(CallState.EXTRA_CALLER_NAME);
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "Iswi Test Caller";
        }

        TextView title = new TextView(this);
        title.setText("Incoming call");
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);

        TextView caller = new TextView(this);
        caller.setText(callerName);
        caller.setTextSize(20);
        caller.setGravity(Gravity.CENTER);

        Button answer = new Button(this);
        answer.setText("Answer");
        answer.setOnClickListener(view -> answerCall());

        Button decline = new Button(this);
        decline.setText("Decline");
        decline.setOnClickListener(view -> declineCall());

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);
        actions.addView(decline);
        actions.addView(answer);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(40, 40, 40, 40);
        root.addView(title);
        root.addView(caller);
        root.addView(actions);
        setContentView(root);
    }

    private void showOverLockScreen() {
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );

        KeyguardManager keyguardManager = getSystemService(KeyguardManager.class);
        if (keyguardManager != null) {
            keyguardManager.requestDismissKeyguard(this, null);
        }
    }

    private void answerCall() {
        TestConnection connection = CallState.getCurrentConnection();
        if (connection != null) {
            connection.answerFromUi();
        }
        startActivity(new Intent(this, InCallActivity.class));
        finish();
    }

    private void declineCall() {
        TestConnection connection = CallState.getCurrentConnection();
        if (connection != null) {
            connection.rejectFromUi();
        }
        finish();
    }
}
