package co.iswi_linc.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

public class IswiNativeBridge {
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4101;
    private final Activity activity;
    private final SharedPreferences prefs;

    public IswiNativeBridge(Activity activity) {
        this.activity = activity;
        this.prefs = IswiCallStore.prefs(activity);
    }

    @JavascriptInterface
    public String getFcmToken() {
        return prefs.getString(IswiCallStore.KEY_FCM_TOKEN, "");
    }

    @JavascriptInterface
    public String requestFcmToken() {
        FirebaseMessaging.getInstance().getToken()
            .addOnSuccessListener(token -> IswiCallStore.saveFcmToken(activity, token))
            .addOnFailureListener(error -> {
                // The web side will retry after the next app/session load.
            });
        return getFcmToken();
    }

    @JavascriptInterface
    public void refreshFcmToken() {
        IswiCallStore.saveFcmToken(activity, "");
        FirebaseMessaging.getInstance().deleteToken()
            .addOnCompleteListener(task -> FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> IswiCallStore.saveFcmToken(activity, token))
                .addOnFailureListener(error -> {
                    // The web side polls getFcmToken() and will retry later.
                })
            );
    }

    @JavascriptInterface
    public String getPendingCall() {
        return IswiCallStore.consumePendingCall(activity);
    }

    @JavascriptInterface
    public void setAuthToken(String token) {
        prefs.edit().putString(IswiCallStore.KEY_AUTH_TOKEN, token == null ? "" : token).apply();
    }

    @JavascriptInterface
    public void setApiUrl(String apiUrl) {
        prefs.edit().putString(IswiCallStore.KEY_API_URL, apiUrl == null ? "" : apiUrl).apply();
        IswiNodeForegroundService.migrateChainUrlForApi(activity, apiUrl);
    }

    @JavascriptInterface
    public void setChainUrl(String chainUrl) {
        String apiUrl = prefs.getString(IswiCallStore.KEY_API_URL, "");
        prefs.edit()
            .putString(IswiNodeForegroundService.KEY_CHAIN_URL, IswiNodeForegroundService.normalizeChainUrlForApi(chainUrl, apiUrl))
            .apply();
    }

    @JavascriptInterface
    public void clearAuthToken() {
        prefs.edit().remove(IswiCallStore.KEY_AUTH_TOKEN).apply();
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        activity.runOnUiThread(() ->
            ActivityCompat.requestPermissions(
                activity,
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                NOTIFICATION_PERMISSION_REQUEST
            )
        );
    }

    @JavascriptInterface
    public String getCallReadiness() {
        try {
            JSONObject status = new JSONObject();
            status.put("notificationsEnabled", NotificationManagerCompat.from(activity).areNotificationsEnabled());
            status.put("notificationPermissionGranted", hasPermission(Manifest.permission.POST_NOTIFICATIONS) || Build.VERSION.SDK_INT < 33);
            status.put("manageOwnCallsGranted", hasPermission(Manifest.permission.MANAGE_OWN_CALLS));
            status.put("batteryOptimizationsIgnored", isIgnoringBatteryOptimizations());
            status.put("canUseFullScreenIntent", canUseFullScreenIntent());
            status.put("callChannelId", IswiCallForegroundService.CHANNEL_CALLS);
            status.put("callChannelImportance", callChannelImportance());
            status.put("sdk", Build.VERSION.SDK_INT);
            return status.toString();
        } catch (Exception ignored) {
            return "{}";
        }
    }

    @JavascriptInterface
    public String getNodeStatus() {
        try {
            return IswiNodeForegroundService.getStatus(activity).toString();
        } catch (Exception ignored) {
            return "{\"available\":false}";
        }
    }

    @JavascriptInterface
    public String setNodeEnabled(boolean enabled) {
        try {
            IswiNodeForegroundService.setEnabled(activity, enabled);
            return getNodeStatus();
        } catch (Exception ignored) {
            return "{\"available\":false}";
        }
    }

    @JavascriptInterface
    public String syncNodeNow() {
        try {
            IswiNodeForegroundService.syncOnce(activity);
            return getNodeStatus();
        } catch (Exception ignored) {
            return "{\"available\":false}";
        }
    }

    @JavascriptInterface
    public void openFullScreenIntentSettings() {
        if (Build.VERSION.SDK_INT < 34) {
            openAppNotificationSettings();
            return;
        }
        Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
        intent.setData(Uri.parse("package:" + activity.getPackageName()));
        openSettings(intent);
    }

    @JavascriptInterface
    public void openAppNotificationSettings() {
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
        openSettings(intent);
    }

    @JavascriptInterface
    public void openBatterySettings() {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 23 && !isIgnoringBatteryOptimizations()) {
            intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
                .setData(Uri.parse("package:" + activity.getPackageName()));
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(Uri.parse("package:" + activity.getPackageName()));
        }
        openSettings(intent);
    }

    private boolean hasPermission(String permission) {
        return ContextCompat.checkSelfPermission(activity, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean canUseFullScreenIntent() {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager manager = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        return manager != null && manager.canUseFullScreenIntent();
    }

    private boolean isIgnoringBatteryOptimizations() {
        if (Build.VERSION.SDK_INT < 23) return true;
        PowerManager powerManager = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        return powerManager != null && powerManager.isIgnoringBatteryOptimizations(activity.getPackageName());
    }

    private int callChannelImportance() {
        if (Build.VERSION.SDK_INT < 26) return -1;
        NotificationManager manager = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return -1;
        NotificationChannel channel = manager.getNotificationChannel(IswiCallForegroundService.CHANNEL_CALLS);
        return channel == null ? 0 : channel.getImportance();
    }

    private void openSettings(Intent intent) {
        activity.runOnUiThread(() -> {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception ignored) {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                    .setData(Uri.parse("package:" + activity.getPackageName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(fallback);
            }
        });
    }
}
