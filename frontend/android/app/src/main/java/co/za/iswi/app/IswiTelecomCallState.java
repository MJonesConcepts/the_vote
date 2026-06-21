package co.iswi_linc.app;

import android.net.Uri;
import android.telecom.PhoneAccountHandle;

final class IswiTelecomCallState {
    static final Uri ISWI_ADDRESS = Uri.fromParts("tel", "0000000000", null);

    private static IswiTelecomConnection currentConnection = null;
    private static PhoneAccountHandle phoneAccountHandle = null;

    private IswiTelecomCallState() {}

    static IswiTelecomConnection getCurrentConnection() {
        return currentConnection;
    }

    static void setCurrentConnection(IswiTelecomConnection connection) {
        currentConnection = connection;
    }

    static PhoneAccountHandle getPhoneAccountHandle() {
        return phoneAccountHandle;
    }

    static void setPhoneAccountHandle(PhoneAccountHandle handle) {
        phoneAccountHandle = handle;
    }
}
