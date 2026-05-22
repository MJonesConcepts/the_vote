package co.iswi.app;

import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "IswiPlugin")
public class IswiPlugin extends Plugin {

    @PluginMethod
    public void getFcmToken(PluginCall call) {
        String token = getContext()
            .getSharedPreferences("iswi_prefs", Context.MODE_PRIVATE)
            .getString("fcm_token", "");
        JSObject ret = new JSObject();
        ret.put("token", token);
        call.resolve(ret);
    }

    /** Web app calls this when a LiveKit call ends to clean up the Telecom connection. */
    @PluginMethod
    public void endCall(PluginCall call) {
        getContext().startService(
            new Intent(getContext(), IswiConnectionService.class)
                .setAction(IswiConnectionService.ACTION_END));
        call.resolve();
    }

    /** Web app calls this after accepting — dismisses the native notification. */
    @PluginMethod
    public void acceptCall(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager)
            getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(IswiConnectionService.NOTIF_ID);
        call.resolve();
    }

    /** Web app calls this to decline — dismisses the native notification. */
    @PluginMethod
    public void declineCall(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager)
            getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(IswiConnectionService.NOTIF_ID);
        call.resolve();
    }
}
