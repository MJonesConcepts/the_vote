package co.iswi.app;

import android.app.Application;
import android.util.Log;

import com.google.firebase.messaging.FirebaseMessaging;

import java.util.concurrent.Executors;

public class IswiApplication extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        fetchFcmToken();
    }

    private void fetchFcmToken() {
        // Run on a background thread — Samsung freezes the main thread of
        // backgrounded apps, which would silently stall the default executor.
        FirebaseMessaging.getInstance().getToken()
            .addOnCompleteListener(Executors.newSingleThreadExecutor(), task -> {
                if (!task.isSuccessful()) {
                    Log.e("ISWI", "FCM token FAILED: " + task.getException());
                    return;
                }
                String token = task.getResult();
                Log.e("ISWI", "FCM token OK: " + token);
                getSharedPreferences("iswi_prefs", MODE_PRIVATE)
                    .edit().putString("fcm_token", token).apply();
            });
    }
}
