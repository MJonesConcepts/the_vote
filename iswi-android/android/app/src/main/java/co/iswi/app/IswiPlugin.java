package co.iswi.app;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Exposes native capabilities to the web app at home.iswi.co.za.
 *
 * Usage from JS (injected by Capacitor bridge):
 *   const { IswiPlugin } = Capacitor.Plugins;
 *   const { token } = await IswiPlugin.getFcmToken();   // returns FCM registration token
 *   await IswiPlugin.acceptCall({ conversationId, callerId });
 *   await IswiPlugin.declineCall({ conversationId, callerId });
 */
@CapacitorPlugin(name = "IswiPlugin")
public class IswiPlugin extends Plugin {

    /** Returns the FCM registration token so the web app can POST it to the backend. */
    @PluginMethod
    public void getFcmToken(PluginCall call) {
        String token = getContext()
            .getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
            .getString("fcm_token", "");
        JSObject ret = new JSObject();
        ret.put("token", token);
        call.resolve(ret);
    }

    /** Web app calls this after accepting a call to dismiss any native notification. */
    @PluginMethod
    public void acceptCall(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager)
            getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(FcmService.CALL_NOTIF_ID);
        call.resolve();
    }

    /** Web app calls this to decline and dismiss the native notification. */
    @PluginMethod
    public void declineCall(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager)
            getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(FcmService.CALL_NOTIF_ID);
        call.resolve();
    }
}
