package co.iswi.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class IswiIncomingCallActivity extends Activity {
    private IswiCallPayload payload = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureLockScreenDisplay();
        readPayload(getIntent());
        setContentView(buildView());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readPayload(intent);
        setContentView(buildView());
    }

    private void configureLockScreenDisplay() {
        Window window = getWindow();
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
        );
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager keyguardManager = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (keyguardManager != null) {
                keyguardManager.requestDismissKeyguard(this, null);
            }
        }
    }

    private void readPayload(Intent intent) {
        payload = IswiCallPayload.fromIntent(intent);
    }

    private LinearLayout buildView() {
        IswiCallPayload current = payload == null
            ? new IswiCallPayload("", "", "", "video", "", false)
            : payload;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(40), dp(28), dp(40));
        root.setBackgroundColor(Color.rgb(7, 24, 16));
        root.setLayoutParams(new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        TextView label = new TextView(this);
        label.setText(("voice".equals(current.mode) ? "Incoming voice call" : "Incoming video call").toUpperCase());
        label.setTextColor(Color.rgb(146, 218, 146));
        label.setTextSize(13);
        label.setGravity(Gravity.CENTER);
        label.setLetterSpacing(0.12f);
        root.addView(label, matchWidthWrapHeight());

        TextView name = new TextView(this);
        name.setText(current.callerName.isEmpty() ? "Iswi-Linc caller" : current.callerName);
        name.setTextColor(Color.WHITE);
        name.setTextSize(28);
        name.setGravity(Gravity.CENTER);
        name.setPadding(0, dp(18), 0, dp(30));
        root.addView(name, matchWidthWrapHeight());

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);
        actions.setPadding(0, dp(8), 0, 0);

        Button reject = new Button(this);
        reject.setText("Reject");
        reject.setTextColor(Color.WHITE);
        reject.setBackgroundColor(Color.rgb(97, 33, 33));
        reject.setOnClickListener(v -> sendServiceAction(IswiCallForegroundService.ACTION_DECLINE));
        LinearLayout.LayoutParams rejectParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        rejectParams.setMargins(0, 0, dp(8), 0);
        actions.addView(reject, rejectParams);

        Button answer = new Button(this);
        answer.setText("Answer");
        answer.setTextColor(Color.WHITE);
        answer.setBackgroundColor(Color.rgb(48, 173, 8));
        answer.setOnClickListener(v -> sendServiceAction(IswiCallForegroundService.ACTION_ACCEPT));
        LinearLayout.LayoutParams answerParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        answerParams.setMargins(dp(8), 0, 0, 0);
        actions.addView(answer, answerParams);

        root.addView(actions, matchWidthWrapHeight());
        return root;
    }

    private void sendServiceAction(String action) {
        if (payload == null) {
            finish();
            return;
        }
        Intent intent = new Intent(this, IswiCallForegroundService.class);
        intent.setAction(action);
        payload.putInto(intent);
        startService(intent);
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(action)) {
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setAction(IswiCallForegroundService.ACTION_ACCEPT);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            payload.withAccepted(true).putInto(openIntent);
            startActivity(openIntent);
        }
        finish();
    }

    private LinearLayout.LayoutParams matchWidthWrapHeight() {
        return new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
