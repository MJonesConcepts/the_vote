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
    private String callerName = "";
    private String callerId = "";
    private String conversationId = "";
    private String mode = "video";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureLockScreenDisplay();
        readIntent(getIntent());
        setContentView(buildView());
        handleAction(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readIntent(intent);
        setContentView(buildView());
        handleAction(intent);
    }

    private void configureLockScreenDisplay() {
        Window window = getWindow();
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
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

    private void readIntent(Intent intent) {
        if (intent == null) return;
        callerName = value(intent, "callerName");
        callerId = value(intent, "callerId");
        conversationId = value(intent, "conversationId");
        mode = "voice".equals(value(intent, "mode")) ? "voice" : "video";
    }

    private void handleAction(Intent intent) {
        if (intent == null) return;
        if (IswiCallManager.ACTION_ACCEPT_CALL.equals(intent.getAction())) {
            answerCall();
        }
    }

    private LinearLayout buildView() {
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
        label.setText(("voice".equals(mode) ? "Incoming voice call" : "Incoming video call").toUpperCase());
        label.setTextColor(Color.rgb(146, 218, 146));
        label.setTextSize(13);
        label.setGravity(Gravity.CENTER);
        label.setLetterSpacing(0.12f);
        root.addView(label, matchWidthWrapHeight());

        TextView name = new TextView(this);
        name.setText(callerName.isEmpty() ? "Iswi-Linc caller" : callerName);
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
        reject.setOnClickListener(v -> rejectCall());
        LinearLayout.LayoutParams rejectParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        rejectParams.setMargins(0, 0, dp(8), 0);
        actions.addView(reject, rejectParams);

        Button answer = new Button(this);
        answer.setText("Answer");
        answer.setTextColor(Color.WHITE);
        answer.setBackgroundColor(Color.rgb(48, 173, 8));
        answer.setOnClickListener(v -> answerCall());
        LinearLayout.LayoutParams answerParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        answerParams.setMargins(dp(8), 0, 0, 0);
        actions.addView(answer, answerParams);

        root.addView(actions, matchWidthWrapHeight());
        return root;
    }

    private LinearLayout.LayoutParams matchWidthWrapHeight() {
        return new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
    }

    private void answerCall() {
        IswiCallManager.markCallAccepted(this, callerName, callerId, conversationId, mode);
        IswiCallManager.openMemosForCall(this, callerId, true);
        finish();
    }

    private void rejectCall() {
        Intent intent = IswiCallManager.callIntent(
            this,
            IswiCallManager.ACTION_DECLINE_CALL,
            callerName,
            callerId,
            conversationId,
            mode
        );
        IswiCallManager.declineCall(this, intent);
        finish();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private String value(Intent intent, String key) {
        String value = intent.getStringExtra(key);
        return value == null ? "" : value;
    }
}
