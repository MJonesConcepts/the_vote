package co.za.iswi.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class IswiCallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (IswiCallManager.ACTION_ACCEPT_CALL.equals(action)) {
            IswiCallManager.acceptCall(context, intent);
            return;
        }
        if (IswiCallManager.ACTION_DECLINE_CALL.equals(action)) {
            IswiCallManager.declineCall(context, intent);
            return;
        }
        if (IswiCallManager.ACTION_END_CALL.equals(action)) {
            IswiCallManager.handleCallEnd(context, intent.getStringExtra("conversationId"));
        }
    }
}
