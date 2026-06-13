package co.za.iswi.telecomtest;

import android.net.Uri;
import android.telecom.PhoneAccountHandle;

final class CallState {
    static final String EXTRA_CALL_ID = "call_id";
    static final String EXTRA_CALLER_NAME = "caller_name";

    static final Uri TEST_ADDRESS = Uri.fromParts("tel", "0000000000", null);

    private static TestConnection currentConnection;
    private static PhoneAccountHandle phoneAccountHandle;

    private CallState() {
    }

    static TestConnection getCurrentConnection() {
        return currentConnection;
    }

    static void setCurrentConnection(TestConnection connection) {
        currentConnection = connection;
    }

    static PhoneAccountHandle getPhoneAccountHandle() {
        return phoneAccountHandle;
    }

    static void setPhoneAccountHandle(PhoneAccountHandle handle) {
        phoneAccountHandle = handle;
    }
}

