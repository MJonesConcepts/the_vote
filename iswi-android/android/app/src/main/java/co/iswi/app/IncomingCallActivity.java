package co.iswi.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

/**
 * Persistent native incoming call screen launched from onShowIncomingCallUi().
 * This is the Telecom-approved path — MANAGE_OWN_CALLS apps are explicitly
 * exempt from Android 14+ background activity start restrictions for this callback.
 * No FSI is used, which removes the Samsung suppression trigger.
 */
public class IncomingCallActivity extends AppCompatActivity {

    private String conversationId;
    private String callerId;
    private String callerName;
    private String mode;
    private boolean handled = false;

    private final BroadcastReceiver callEndedReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (!handled) finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Log.e("ISWI", "IncomingCallActivity.onCreate");

        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }

        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_incoming_call);

        conversationId = getIntent().getStringExtra("conversationId");
        callerId       = getIntent().getStringExtra("callerId");
        callerName     = getIntent().getStringExtra("callerName");
        mode           = getIntent().getStringExtra("mode");
        if (callerName == null) callerName = "Unknown";
        if (mode == null)       mode       = "voice";

        ((TextView) findViewById(R.id.tvCallerName)).setText(callerName);
        ((TextView) findViewById(R.id.tvCallType)).setText("Incoming " + mode + " call");

        ((Button) findViewById(R.id.btnAnswer)).setOnClickListener(v -> accept());
        ((Button) findViewById(R.id.btnDecline)).setOnClickListener(v -> decline());

        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (!handled) finish();
        }, 45000);

        IntentFilter filter = new IntentFilter("co.iswi.app.CALL_ENDED_NATIVE");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(callEndedReceiver, filter, RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(callEndedReceiver, filter);
        }
    }

    private void accept() {
        if (handled) return;
        handled = true;

        startService(new Intent(this, IswiConnectionService.class)
            .setAction(IswiConnectionService.ACTION_ANSWER));
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE))
            .cancel(IswiConnectionService.NOTIF_ID);
        IswiApplication.clearPendingCall(this);

        startActivity(new Intent(this, MainActivity.class)
            .setAction(MainActivity.ACTION_ACCEPT_CALL)
            .putExtra("conversationId", conversationId)
            .putExtra("callerId",       callerId)
            .putExtra("callerName",     callerName)
            .putExtra("mode",           mode)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        finish();
    }

    private void decline() {
        if (handled) return;
        handled = true;

        startService(new Intent(this, IswiConnectionService.class)
            .setAction(IswiConnectionService.ACTION_STOP));
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE))
            .cancel(IswiConnectionService.NOTIF_ID);
        IswiApplication.clearPendingCall(this);

        sendBroadcast(new Intent(this, IswiCallReceiver.class)
            .setAction(IswiCallReceiver.ACTION_DECLINE)
            .putExtra("conversationId", conversationId)
            .putExtra("callerId",       callerId));
        finish();
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(callEndedReceiver); } catch (Exception ignored) {}
        super.onDestroy();
    }
}
