package co.za.iswi.telecomtest;

import android.content.Context;
import android.os.Bundle;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;

import java.util.UUID;

final class IncomingCallLauncher {
    private IncomingCallLauncher() {
    }

    static void launch(Context context, String callerName) {
        TelecomManager telecomManager = context.getSystemService(TelecomManager.class);
        PhoneAccountHandle handle = PhoneAccountRegistrar.ensureRegistered(context);
        if (telecomManager == null || handle == null) return;

        Bundle extras = new Bundle();
        extras.putString(CallState.EXTRA_CALL_ID, UUID.randomUUID().toString());
        extras.putString(CallState.EXTRA_CALLER_NAME, callerName);
        extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, handle);

        telecomManager.addNewIncomingCall(handle, extras);
    }
}
