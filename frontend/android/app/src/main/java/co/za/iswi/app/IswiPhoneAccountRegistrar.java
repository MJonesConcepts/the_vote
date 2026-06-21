package co.iswi_linc.app;

import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;

final class IswiPhoneAccountRegistrar {
    private IswiPhoneAccountRegistrar() {}

    static PhoneAccountHandle ensureRegistered(Context context) {
        if (context == null || Build.VERSION.SDK_INT < 26) return null;
        PhoneAccountHandle existing = IswiTelecomCallState.getPhoneAccountHandle();
        if (existing != null) return existing;

        TelecomManager telecomManager = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
        if (telecomManager == null) return null;

        PhoneAccountHandle handle = new PhoneAccountHandle(
            new ComponentName(context, IswiVoiceConnectionService.class),
            "iswi-linc-calls"
        );
        PhoneAccount account = PhoneAccount.builder(handle, "Iswi-Linc")
            .setCapabilities(PhoneAccount.CAPABILITY_SELF_MANAGED)
            .build();

        try {
            telecomManager.registerPhoneAccount(account);
            IswiTelecomCallState.setPhoneAccountHandle(handle);
            return handle;
        } catch (Exception ignored) {
            return null;
        }
    }
}
