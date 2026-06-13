package co.za.iswi.telecomtest;

import android.content.ComponentName;
import android.content.Context;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;

final class PhoneAccountRegistrar {
    private PhoneAccountRegistrar() {
    }

    static PhoneAccountHandle ensureRegistered(Context context) {
        PhoneAccountHandle existing = CallState.getPhoneAccountHandle();
        if (existing != null) return existing;

        TelecomManager telecomManager = context.getSystemService(TelecomManager.class);
        if (telecomManager == null) return null;

        PhoneAccountHandle handle = new PhoneAccountHandle(
            new ComponentName(context, VoiceConnectionService.class),
            "iswi-telecom-test"
        );
        PhoneAccount account = PhoneAccount.builder(handle, "Iswi Telecom Test")
            .setCapabilities(PhoneAccount.CAPABILITY_SELF_MANAGED)
            .build();

        telecomManager.registerPhoneAccount(account);
        CallState.setPhoneAccountHandle(handle);
        return handle;
    }
}

