package co.iswi.app;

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
    private static final String PREFS_NAME = "iswi_native";
    private static final String KEY_FCM_TOKEN = "fcmToken";
    private static final String KEY_AUTH_TOKEN = "authToken";
    private static final String KEY_API_URL = "apiUrl";
    private final Activity activity;
    private final SharedPreferences prefs;

    public IswiNativeBridge(Activity activity) {
        this.activity = activity;
        this.prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String getFcmToken() {
        return prefs.getString(KEY_FCM_TOKEN, "");
    }

    @JavascriptInterface
    public String requestFcmToken() {
        FirebaseMessaging.getInstance().getToken()
            .addOnSuccessListener(token -> saveFcmToken(activity, token))
            .addOnFailureListener(error -> {
                // The web side will retry after the next app/session load.
            });
        return getFcmToken();
    }

    @JavascriptInterface
    public void setAuthToken(String token) {
        prefs.edit().putString(KEY_AUTH_TOKEN, token == null ? "" : token).apply();
    }

    @JavascriptInterface
    public void setApiUrl(String apiUrl) {
        prefs.edit().putString(KEY_API_URL, apiUrl == null ? "" : apiUrl).apply();
    }

    @JavascriptInterface
    public void clearAuthToken() {
        prefs.edit().remove(KEY_AUTH_TOKEN).apply();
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

    static void saveFcmToken(Context context, String token) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_FCM_TOKEN, token == null ? "" : token)
            .apply();
    }
}
