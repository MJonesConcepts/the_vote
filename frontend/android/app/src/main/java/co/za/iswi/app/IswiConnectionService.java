package co.iswi.app;

import android.net.Uri;
import android.os.Bundle;
import android.telecom.Connection;
import android.telecom.ConnectionRequest;
import android.telecom.ConnectionService;
import android.telecom.DisconnectCause;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telecom.VideoProfile;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class IswiConnectionService extends ConnectionService {
    private static final Map<String, IswiConnection> ACTIVE_CONNECTIONS = new ConcurrentHashMap<>();

    public static void setCallActive(String conversationId) {
        IswiConnection connection = ACTIVE_CONNECTIONS.get(conversationId == null ? "" : conversationId);
        if (connection != null) connection.setActive();
    }

    public static void rejectCall(String conversationId) {
        IswiConnection connection = ACTIVE_CONNECTIONS.get(conversationId == null ? "" : conversationId);
        if (connection != null) {
            connection.setDisconnected(new DisconnectCause(DisconnectCause.REJECTED));
            ACTIVE_CONNECTIONS.remove(connection.conversationId);
            connection.destroy();
        }
    }

    public static void endCall(String conversationId) {
        IswiConnection connection = ACTIVE_CONNECTIONS.get(conversationId == null ? "" : conversationId);
        if (connection != null) {
            connection.setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
            ACTIVE_CONNECTIONS.remove(connection.conversationId);
            connection.destroy();
        }
    }

    @Override
    public Connection onCreateIncomingConnection(PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        Bundle extras = request == null ? Bundle.EMPTY : request.getExtras();
        IswiConnection connection = new IswiConnection(
            extras.getString(IswiTelecomManager.EXTRA_CALLER_NAME, ""),
            extras.getString(IswiTelecomManager.EXTRA_CALLER_ID, ""),
            extras.getString(IswiTelecomManager.EXTRA_CONVERSATION_ID, ""),
            extras.getString(IswiTelecomManager.EXTRA_MODE, "video")
        );
        connection.setAddress(Uri.fromParts("iswi", connection.callerId, null), TelecomManager.PRESENTATION_ALLOWED);
        connection.setCallerDisplayName(connection.callerName.isEmpty() ? "Iswi-Linc caller" : connection.callerName, TelecomManager.PRESENTATION_ALLOWED);
        connection.setConnectionProperties(Connection.PROPERTY_SELF_MANAGED);
        connection.setAudioModeIsVoip(true);
        connection.setVideoState("voice".equals(connection.mode) ? VideoProfile.STATE_AUDIO_ONLY : VideoProfile.STATE_BIDIRECTIONAL);
        connection.setRinging();
        ACTIVE_CONNECTIONS.put(connection.conversationId, connection);
        return connection;
    }

    @Override
    public void onCreateIncomingConnectionFailed(PhoneAccountHandle connectionManagerPhoneAccount, ConnectionRequest request) {
        Bundle extras = request == null ? Bundle.EMPTY : request.getExtras();
        IswiCallManager.rejectCall(
            this,
            extras.getString(IswiTelecomManager.EXTRA_CALLER_NAME, ""),
            extras.getString(IswiTelecomManager.EXTRA_CALLER_ID, ""),
            extras.getString(IswiTelecomManager.EXTRA_CONVERSATION_ID, ""),
            extras.getString(IswiTelecomManager.EXTRA_MODE, "video")
        );
    }

    private class IswiConnection extends Connection {
        final String callerName;
        final String callerId;
        final String conversationId;
        final String mode;

        IswiConnection(String callerName, String callerId, String conversationId, String mode) {
            this.callerName = callerName == null ? "" : callerName;
            this.callerId = callerId == null ? "" : callerId;
            this.conversationId = conversationId == null ? "" : conversationId;
            this.mode = "voice".equals(mode) ? "voice" : "video";
        }

        @Override
        public void onShowIncomingCallUi() {
            IswiCallManager.showIncomingCallUi(IswiConnectionService.this, callerName, callerId, conversationId, mode);
        }

        @Override
        public void onAnswer() {
            answer();
        }

        @Override
        public void onAnswer(int videoState) {
            answer();
        }

        @Override
        public void onReject() {
            IswiCallManager.rejectCall(IswiConnectionService.this, callerName, callerId, conversationId, mode);
            setDisconnected(new DisconnectCause(DisconnectCause.REJECTED));
            ACTIVE_CONNECTIONS.remove(conversationId);
            destroy();
        }

        @Override
        public void onDisconnect() {
            IswiCallManager.cancelCallNotification(IswiConnectionService.this);
            setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
            ACTIVE_CONNECTIONS.remove(conversationId);
            destroy();
        }

        private void answer() {
            IswiCallManager.markCallAccepted(IswiConnectionService.this, callerName, callerId, conversationId, mode);
            IswiCallManager.openMemosForCall(IswiConnectionService.this, callerId, true);
            setActive();
        }
    }
}
