package co.iswi_linc.app;

import android.content.Context;
import android.content.SharedPreferences;

final class IswiCallStore {
    static final String PREFS_NAME = "iswi_native";
    static final String KEY_FCM_TOKEN = "fcmToken";
    static final String KEY_AUTH_TOKEN = "authToken";
    static final String KEY_API_URL = "apiUrl";
    static final String KEY_PENDING_CALL = "pendingCall";
    static final String KEY_ACTIVE_CALL = "activeCall";

    private IswiCallStore() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static void saveFcmToken(Context context, String token) {
        prefs(context).edit().putString(KEY_FCM_TOKEN, token == null ? "" : token).apply();
    }

    static String consumePendingCall(Context context) {
        SharedPreferences prefs = prefs(context);
        String pending = prefs.getString(KEY_PENDING_CALL, "");
        if (!pending.isEmpty()) {
            prefs.edit().remove(KEY_PENDING_CALL).apply();
        }
        return pending;
    }

    static void savePendingCall(Context context, IswiCallPayload payload) {
        if (payload == null) return;
        prefs(context).edit().putString(KEY_PENDING_CALL, payload.toJson()).apply();
    }

    static void saveActiveCall(Context context, IswiCallPayload payload) {
        if (payload == null) return;
        prefs(context).edit().putString(KEY_ACTIVE_CALL, payload.toJson()).apply();
    }

    static void clearActiveCall(Context context) {
        prefs(context).edit().remove(KEY_ACTIVE_CALL).apply();
    }
}
