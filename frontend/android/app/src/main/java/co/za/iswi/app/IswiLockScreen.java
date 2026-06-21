package co.iswi_linc.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.os.Build;
import android.view.Window;
import android.view.WindowManager;

final class IswiLockScreen {
    private IswiLockScreen() {}

    static void prepareForCall(Activity activity) {
        if (activity == null) return;
        Window window = activity.getWindow();
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );
        if (Build.VERSION.SDK_INT >= 27) {
            activity.setShowWhenLocked(true);
            activity.setTurnScreenOn(true);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            requestDismissKeyguard(activity);
        }
    }

    static void requestDismissKeyguard(Activity activity) {
        if (activity == null || Build.VERSION.SDK_INT < 26) return;
        KeyguardManager keyguardManager = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
        if (keyguardManager != null) {
            keyguardManager.requestDismissKeyguard(activity, null);
        }
    }
}
