package co.iswi_linc.app;

import android.telecom.Connection;
import android.telecom.DisconnectCause;
import android.telecom.TelecomManager;

public class IswiTelecomConnection extends Connection {
    IswiTelecomConnection() {
        setAddress(IswiTelecomCallState.ISWI_ADDRESS, TelecomManager.PRESENTATION_ALLOWED);
        setConnectionProperties(Connection.PROPERTY_SELF_MANAGED);
        setAudioModeIsVoip(true);
        setRinging();
    }

    @Override
    public void onAnswer() {
        answerFromUi();
    }

    @Override
    public void onReject() {
        rejectFromUi();
    }

    @Override
    public void onDisconnect() {
        disconnectFromUi();
    }

    void answerFromUi() {
        setActive();
    }

    void rejectFromUi() {
        setDisconnected(new DisconnectCause(DisconnectCause.REJECTED));
        destroy();
        IswiTelecomCallState.setCurrentConnection(null);
    }

    void disconnectFromUi() {
        setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
        destroy();
        IswiTelecomCallState.setCurrentConnection(null);
    }
}
