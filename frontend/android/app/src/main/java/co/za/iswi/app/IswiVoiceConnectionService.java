package co.iswi_linc.app;

import android.content.Intent;
import android.os.Bundle;
import android.telecom.Connection;
import android.telecom.ConnectionRequest;
import android.telecom.ConnectionService;

public class IswiVoiceConnectionService extends ConnectionService {
    @Override
    public Connection onCreateIncomingConnection(android.telecom.PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        IswiTelecomConnection connection = new IswiTelecomConnection();
        IswiTelecomCallState.setCurrentConnection(connection);

        Bundle extras = request == null ? null : request.getExtras();
        IswiCallPayload payload = extras == null ? null : IswiCallPayload.fromBundle(extras);
        if (payload != null) {
            Intent intent = new Intent(this, IswiIncomingCallActivity.class);
            intent.setAction(IswiCallForegroundService.ACTION_OPEN);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            payload.putInto(intent);
            startActivity(intent);
        }

        return connection;
    }

    @Override
    public void onCreateIncomingConnectionFailed(android.telecom.PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        IswiTelecomCallState.setCurrentConnection(null);
    }
}
