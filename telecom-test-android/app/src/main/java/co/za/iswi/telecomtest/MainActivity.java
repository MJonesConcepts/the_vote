package co.za.iswi.telecomtest;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.os.Build;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.os.Bundle;

import androidx.core.app.ActivityCompat;

public class MainActivity extends BaseCallActivity {
    static final String CHANNEL_CALLS = "test_calls";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createNotificationChannel();
        requestNotificationPermission();
        PhoneAccountRegistrar.ensureRegistered(this);

        TextView title = new TextView(this);
        title.setText("Iswi Telecom Test");
        title.setTextSize(26);
        title.setGravity(Gravity.CENTER);

        Button trigger = new Button(this);
        trigger.setText("Trigger incoming test call");
        trigger.setOnClickListener(view -> IncomingCallLauncher.launch(this, "Manual Test Caller"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(40, 40, 40, 40);
        root.addView(title);
        root.addView(trigger);
        setContentView(root);
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ActivityCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[] { Manifest.permission.POST_NOTIFICATIONS }, 10);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_CALLS,
            "Test Calls",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Incoming Telecom test calls");

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.createNotificationChannel(channel);
        }
    }

}
