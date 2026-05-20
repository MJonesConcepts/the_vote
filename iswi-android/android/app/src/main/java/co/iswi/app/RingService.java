package co.iswi.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;

public class RingService extends Service {

    static final String ACTION_START = "co.iswi.app.RING_START";
    static final String ACTION_STOP  = "co.iswi.app.RING_STOP";
    private static final int RING_NOTIF_ID = 1002;
    private static final String RING_CHANNEL = "iswi_ring_service";

    private Ringtone ringtone;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopRinging();
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureRingChannel();

        Notification notif = new NotificationCompat.Builder(this, RING_CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Incoming call")
            .setContentText("Ringing...")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .build();
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
            startForeground(RING_NOTIF_ID, notif,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(RING_NOTIF_ID, notif);
        }

        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        ringtone = RingtoneManager.getRingtone(this, uri);
        if (ringtone != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone.setLooping(true);
            }
            ringtone.play();
            Log.d(FcmService.TAG, "RingService: ringtone started");
        }

        // Auto-stop after 45 seconds — handles caller hanging up when app is
        // backgrounded/killed and no call:end FCM arrives in time.
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            Log.d(FcmService.TAG, "RingService: auto-stop after 45s");
            stopRinging();
            stopSelf();
        }, 45000);

        // START_NOT_STICKY prevents Android from restarting this service after
        // phone reboot or process kill — ringing on restart is very bad UX.
        return START_NOT_STICKY;
    }

    void stopRinging() {
        if (ringtone != null && ringtone.isPlaying()) {
            ringtone.stop();
        }
        stopForeground(true);
    }

    @Override
    public void onDestroy() {
        stopRinging();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private void ensureRingChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                RING_CHANNEL, "Call ringtone",
                NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE))
                .createNotificationChannel(ch);
        }
    }
}
