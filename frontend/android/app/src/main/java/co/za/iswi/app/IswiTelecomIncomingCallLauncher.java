package co.iswi_linc.app;

import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;

final class IswiTelecomIncomingCallLauncher {
    private IswiTelecomIncomingCallLauncher() {}

    static boolean launch(Context context, IswiCallPayload payload) {
        if (context == null || payload == null || Build.VERSION.SDK_INT < 26) return false;

        TelecomManager telecomManager = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
        PhoneAccountHandle handle = IswiPhoneAccountRegistrar.ensureRegistered(context);
        if (telecomManager == null || handle == null) return false;

        Bundle extras = payload.putInto(new Bundle());
        extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, handle);

        try {
            telecomManager.addNewIncomingCall(handle, extras);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }
}
