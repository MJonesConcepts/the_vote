package co.za.iswi.telecomtest;

import android.content.Intent;
import android.os.Bundle;
import android.telecom.Connection;
import android.telecom.ConnectionRequest;
import android.telecom.ConnectionService;

public class VoiceConnectionService extends ConnectionService {
    @Override
    public Connection onCreateIncomingConnection(android.telecom.PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        TestConnection connection = new TestConnection();
        CallState.setCurrentConnection(connection);

        Bundle extras = request.getExtras();
        String callerName = extras != null ? extras.getString(CallState.EXTRA_CALLER_NAME) : null;
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "Iswi Test Caller";
        }

        Intent intent = new Intent(this, IncomingCallActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.putExtra(CallState.EXTRA_CALLER_NAME, callerName);
        startActivity(intent);

        return connection;
    }

    @Override
    public void onCreateIncomingConnectionFailed(android.telecom.PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        CallState.setCurrentConnection(null);
    }
}
