package co.iswi_linc.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class IswiIncomingCallActivity extends Activity {
    private static final String TAG = "IswiCall";
    private IswiCallPayload payload = null;
    private boolean authenticationInProgress = false;
    private boolean answerInProgress = false;
    private TextView statusText = null;
    private Button rejectButton = null;
    private Button answerButton = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureLockScreenDisplay();
        readPayload(getIntent());
        setContentView(buildView());
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(getIntent().getAction())) {
            authenticateThenAccept();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readPayload(intent);
        setContentView(buildView());
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(intent.getAction())) {
            authenticateThenAccept();
        }
    }

    private void configureLockScreenDisplay() {
        IswiLockScreen.prepareForCall(this);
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

        statusText = new TextView(this);
        statusText.setText("Ringing...");
        statusText.setTextColor(Color.rgb(220, 234, 224));
        statusText.setTextSize(15);
        statusText.setGravity(Gravity.CENTER);
        statusText.setPadding(0, 0, 0, dp(18));
        root.addView(statusText, matchWidthWrapHeight());

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);
        actions.setPadding(0, dp(8), 0, 0);

        rejectButton = new Button(this);
        rejectButton.setText("Reject");
        rejectButton.setTextColor(Color.WHITE);
        rejectButton.setBackgroundColor(Color.rgb(97, 33, 33));
        rejectButton.setOnClickListener(v -> sendServiceAction(IswiCallForegroundService.ACTION_DECLINE));
        LinearLayout.LayoutParams rejectParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        rejectParams.setMargins(0, 0, dp(8), 0);
        actions.addView(rejectButton, rejectParams);

        answerButton = new Button(this);
        answerButton.setText("Answer");
        answerButton.setTextColor(Color.WHITE);
        answerButton.setBackgroundColor(Color.rgb(48, 173, 8));
        answerButton.setOnClickListener(v -> authenticateThenAccept());
        LinearLayout.LayoutParams answerParams = new LinearLayout.LayoutParams(0, dp(54), 1);
        answerParams.setMargins(dp(8), 0, 0, 0);
        actions.addView(answerButton, answerParams);

        root.addView(actions, matchWidthWrapHeight());
        return root;
    }

    private void sendServiceAction(String action) {
        if (answerInProgress && !IswiCallForegroundService.ACTION_DECLINE.equals(action)) return;
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(action)) {
            authenticateThenAccept();
            return;
        }
        performServiceAction(action);
    }

    private void authenticateThenAccept() {
        if (authenticationInProgress || answerInProgress) return;
        if (payload == null) {
            finish();
            return;
        }
        KeyguardManager keyguardManager = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        boolean keyguardLocked = keyguardManager != null && keyguardManager.isKeyguardLocked();
        boolean deviceSecure = keyguardManager != null && keyguardManager.isDeviceSecure();
        Log.i(TAG, "Answer tapped sdk=" + Build.VERSION.SDK_INT + " keyguardLocked=" + keyguardLocked + " deviceSecure=" + deviceSecure);
        if (Build.VERSION.SDK_INT <= 29 && keyguardLocked) {
            Log.i(TAG, "Older Android lock-screen answer: accepting and opening call UI over keyguard");
            showConnectingState();
            performServiceAction(IswiCallForegroundService.ACTION_ACCEPT);
            return;
        }
        if (
            keyguardManager == null ||
                !keyguardLocked ||
                !deviceSecure ||
                Build.VERSION.SDK_INT < 26
        ) {
            Log.i(TAG, "Answer does not require keyguard dismissal");
            showConnectingState();
            performServiceAction(IswiCallForegroundService.ACTION_ACCEPT);
            return;
        }
        authenticationInProgress = true;
        showUnlockingState();
        Log.i(TAG, "Requesting keyguard dismissal before answer");
        keyguardManager.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
            @Override
            public void onDismissSucceeded() {
                Log.i(TAG, "Keyguard dismissal succeeded");
                authenticationInProgress = false;
                showConnectingState();
                performServiceAction(IswiCallForegroundService.ACTION_ACCEPT);
            }

            @Override
            public void onDismissCancelled() {
                Log.w(TAG, "Keyguard dismissal cancelled");
                authenticationInProgress = false;
                resetAnswerState("Unlock cancelled. Tap Answer to try again.");
            }

            @Override
            public void onDismissError() {
                Log.w(TAG, "Keyguard dismissal error");
                authenticationInProgress = false;
                resetAnswerState("Unlock could not start. Tap Answer to try again.");
            }
        });
    }

    private void showUnlockingState() {
        answerInProgress = true;
        if (statusText != null) statusText.setText("Unlock to answer...");
        if (answerButton != null) {
            answerButton.setEnabled(false);
            answerButton.setText("Unlocking...");
        }
        if (rejectButton != null) rejectButton.setEnabled(true);
    }

    private void showConnectingState() {
        answerInProgress = true;
        if (statusText != null) statusText.setText("Connecting...");
        if (answerButton != null) {
            answerButton.setEnabled(false);
            answerButton.setText("Connecting...");
        }
        if (rejectButton != null) rejectButton.setEnabled(false);
    }

    private void resetAnswerState(String message) {
        answerInProgress = false;
        if (statusText != null) statusText.setText(message);
        if (answerButton != null) {
            answerButton.setEnabled(true);
            answerButton.setText("Answer");
        }
        if (rejectButton != null) rejectButton.setEnabled(true);
    }

    private void performServiceAction(String action) {
        if (payload == null) {
            finish();
            return;
        }
        IswiTelecomConnection connection = IswiTelecomCallState.getCurrentConnection();
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(action) && connection != null) {
            connection.answerFromUi();
        } else if (IswiCallForegroundService.ACTION_DECLINE.equals(action) && connection != null) {
            connection.rejectFromUi();
        }
        Log.i(TAG, "Sending call service action=" + action);
        Intent intent = new Intent(this, IswiCallForegroundService.class);
        intent.setAction(action);
        payload.putInto(intent);
        startService(intent);
        if (IswiCallForegroundService.ACTION_ACCEPT.equals(action)) {
            if (Build.VERSION.SDK_INT >= 30) {
                IswiLockScreen.requestDismissKeyguard(this);
            }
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
