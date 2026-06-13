package co.za.iswi.telecomtest;

import android.telecom.Connection;
import android.telecom.DisconnectCause;

public class TestConnection extends Connection {
    TestConnection() {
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
        CallState.setCurrentConnection(null);
    }

    void disconnectFromUi() {
        setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
        destroy();
        CallState.setCurrentConnection(null);
    }
}

