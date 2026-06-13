package co.za.iswi.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.firebase.messaging.FirebaseMessaging;

public class IswiNativeBridge {
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4101;
    private final Activity activity;
    private final SharedPreferences prefs;

    public IswiNativeBridge(Activity activity) {
        this.activity = activity;
        this.prefs = activity.getSharedPreferences(IswiCallManager.PREFS_NAME, Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String getFcmToken() {
        return prefs.getString(IswiCallManager.KEY_FCM_TOKEN, "");
    }

    @JavascriptInterface
    public String requestFcmToken() {
        FirebaseMessaging.getInstance().getToken()
            .addOnSuccessListener(token -> IswiCallManager.saveFcmToken(activity, token))
            .addOnFailureListener(error -> {
                // The web side will retry after the next app/session load.
            });
        return getFcmToken();
    }

    @JavascriptInterface
    public String getPendingCall() {
        String pending = prefs.getString(IswiCallManager.KEY_PENDING_CALL, "");
        if (!pending.isEmpty()) {
            prefs.edit().remove(IswiCallManager.KEY_PENDING_CALL).apply();
        }
        return pending;
    }

    @JavascriptInterface
    public void setAuthToken(String token) {
        prefs.edit().putString(IswiCallManager.KEY_AUTH_TOKEN, token == null ? "" : token).apply();
    }

    @JavascriptInterface
    public void setApiUrl(String apiUrl) {
        prefs.edit().putString(IswiCallManager.KEY_API_URL, apiUrl == null ? "" : apiUrl).apply();
    }

    @JavascriptInterface
    public void clearAuthToken() {
        prefs.edit().remove(IswiCallManager.KEY_AUTH_TOKEN).apply();
    }

    @JavascriptInterface
    public void endCall() {
        IswiCallManager.cancelCallNotification(activity);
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
}
