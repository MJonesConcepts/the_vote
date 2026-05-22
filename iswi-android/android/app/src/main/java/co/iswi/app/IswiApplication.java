package co.iswi.app;

import android.app.Application;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.util.Log;

import com.google.firebase.messaging.FirebaseMessaging;

import java.util.concurrent.Executors;

public class IswiApplication extends Application {

    static final String PHONE_ACCOUNT_ID = "iswi_voip";

    @Override
    public void onCreate() {
        super.onCreate();
        registerPhoneAccount();
        if (isMainProcess()) {
            retryPendingCall();
            fetchFcmToken();
        }
    }

    private boolean isMainProcess() {
        try {
            if (Build.VERSION.SDK_INT >= 28) {
                return getPackageName().equals(Application.getProcessName());
            }
            java.io.BufferedReader br = new java.io.BufferedReader(
                new java.io.FileReader("/proc/self/cmdline"));
            String name = br.readLine().trim().replace("\0", "");
            br.close();
            return getPackageName().equals(name);
        } catch (Exception e) {
            return true;
        }
    }

    private void retryPendingCall() {
        android.content.SharedPreferences prefs =
            getSharedPreferences("iswi_prefs", MODE_PRIVATE);
        long callTime = prefs.getLong("pending_call_time", 0);
        if (callTime == 0) return;
        if (System.currentTimeMillis() - callTime > 30000) {
            clearPendingCall(this);
            return;
        }
        String callerName     = prefs.getString("pending_call_name", "Unknown");
        String callerId       = prefs.getString("pending_call_id",   "");
        String conversationId = prefs.getString("pending_call_cid",  "");
        String mode           = prefs.getString("pending_call_mode", "voice");
        if (callerId.isEmpty()) return;

        Log.e("ISWI", "Retrying addNewIncomingCall for: " + callerName);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                TelecomManager tm = (TelecomManager) getSystemService(TELECOM_SERVICE);
                if (tm == null) return;
                android.os.Bundle extras = new android.os.Bundle();
                extras.putString("callerName",     callerName);
                extras.putString("callerId",       callerId);
                extras.putString("conversationId", conversationId);
                extras.putString("mode",           mode);
                tm.addNewIncomingCall(getPhoneAccountHandle(this), extras);
            } catch (Exception e) {
                Log.e("ISWI", "Retry failed: " + e.getMessage());
            }
        }
    }

    static void clearPendingCall(Context ctx) {
        ctx.getSharedPreferences("iswi_prefs", MODE_PRIVATE).edit()
            .remove("pending_call_name").remove("pending_call_id")
            .remove("pending_call_cid").remove("pending_call_mode")
            .remove("pending_call_time").commit();
        Log.e("ISWI", "Pending call cleared");
    }

    private void registerPhoneAccount() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            TelecomManager tm = (TelecomManager) getSystemService(Context.TELECOM_SERVICE);
            if (tm == null) return;
            PhoneAccount account = new PhoneAccount.Builder(getPhoneAccountHandle(this), "Iswi")
                .setCapabilities(
                    PhoneAccount.CAPABILITY_SELF_MANAGED |
                    PhoneAccount.CAPABILITY_SUPPORTS_VIDEO_CALLING)
                .addSupportedUriScheme(PhoneAccount.SCHEME_TEL)
                .addSupportedUriScheme(PhoneAccount.SCHEME_SIP)
                .build();
            tm.registerPhoneAccount(account);
            Log.e("ISWI", "PhoneAccount registered");
        } catch (Exception e) {
            Log.e("ISWI", "PhoneAccount registration FAILED: " + e.getMessage());
        }
    }

    static PhoneAccountHandle getPhoneAccountHandle(Context ctx) {
        return new PhoneAccountHandle(
            new ComponentName(ctx, IswiConnectionService.class),
            PHONE_ACCOUNT_ID);
    }

    private void fetchFcmToken() {
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                long currentVersion = 0;
                try {
                    currentVersion = getPackageManager()
                        .getPackageInfo(getPackageName(), 0).getLongVersionCode();
                } catch (Exception ignored) {}

                long storedVersion = getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .getLong("app_version_code", -1);

                if (storedVersion != currentVersion) {
                    Log.e("ISWI", "Version changed — refreshing FCM token");
                    try { FirebaseMessaging.getInstance().deleteToken(); } catch (Exception ignored) {}
                    getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                        .edit().putLong("app_version_code", currentVersion)
                        .remove("fcm_token").apply();
                }
            } catch (Exception e) {
                Log.e("ISWI", "Version check failed: " + e.getMessage());
            }

            FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(Executors.newSingleThreadExecutor(), task -> {
                    if (!task.isSuccessful()) return;
                    String token = task.getResult();
                    Log.e("ISWI", "FCM token OK");
                    getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                        .edit().putString("fcm_token", token).apply();
                });
        });
    }
}
