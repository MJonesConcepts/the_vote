package co.iswi.app;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telecom.VideoProfile;

public final class IswiTelecomManager {
    public static final String EXTRA_CALLER_NAME = "co.iswi.app.extra.CALLER_NAME";
    public static final String EXTRA_CALLER_ID = "co.iswi.app.extra.CALLER_ID";
    public static final String EXTRA_CONVERSATION_ID = "co.iswi.app.extra.CONVERSATION_ID";
    public static final String EXTRA_MODE = "co.iswi.app.extra.MODE";

    private static final String PHONE_ACCOUNT_ID = "iswi_linc_calls";

    private IswiTelecomManager() {}

    public static void registerPhoneAccount(Context context) {
        if (Build.VERSION.SDK_INT < 23) return;
        TelecomManager telecomManager = telecomManager(context);
        if (telecomManager == null) return;

        PhoneAccountHandle handle = phoneAccountHandle(context);
        PhoneAccount account = PhoneAccount.builder(handle, "Iswi-Linc")
            .setCapabilities(PhoneAccount.CAPABILITY_SELF_MANAGED)
            .setShortDescription("Iswi-Linc calls")
            .build();
        try {
            telecomManager.registerPhoneAccount(account);
        } catch (Exception ignored) {
            // The notification fallback still handles calls if Telecom refuses registration.
        }
    }

    public static boolean reportIncomingCall(
        Context context,
        String callerName,
        String callerId,
        String conversationId,
        String mode
    ) {
        if (Build.VERSION.SDK_INT < 23) return false;
        if (isBlank(callerId) || isBlank(conversationId)) return false;

        TelecomManager telecomManager = telecomManager(context);
        if (telecomManager == null) return false;

        PhoneAccountHandle handle = phoneAccountHandle(context);
        registerPhoneAccount(context);

        try {
            if (Build.VERSION.SDK_INT >= 26 && !telecomManager.isIncomingCallPermitted(handle)) {
                return false;
            }
        } catch (Exception ignored) {
            // Some devices/OEMs throw here before the account is fully accepted.
        }

        Bundle extras = new Bundle();
        extras.putParcelable(TelecomManager.EXTRA_INCOMING_CALL_ADDRESS, Uri.fromParts("iswi", callerId, null));
        extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, handle);
        extras.putString(EXTRA_CALLER_NAME, callerName == null ? "" : callerName);
        extras.putString(EXTRA_CALLER_ID, callerId);
        extras.putString(EXTRA_CONVERSATION_ID, conversationId);
        extras.putString(EXTRA_MODE, "voice".equals(mode) ? "voice" : "video");
        extras.putInt(
            TelecomManager.EXTRA_START_CALL_WITH_VIDEO_STATE,
            "voice".equals(mode) ? VideoProfile.STATE_AUDIO_ONLY : VideoProfile.STATE_BIDIRECTIONAL
        );

        try {
            telecomManager.addNewIncomingCall(handle, extras);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static TelecomManager telecomManager(Context context) {
        return (TelecomManager) context.getApplicationContext().getSystemService(Context.TELECOM_SERVICE);
    }

    private static PhoneAccountHandle phoneAccountHandle(Context context) {
        return new PhoneAccountHandle(
            new ComponentName(context.getApplicationContext(), IswiConnectionService.class),
            PHONE_ACCOUNT_ID
        );
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }
}
