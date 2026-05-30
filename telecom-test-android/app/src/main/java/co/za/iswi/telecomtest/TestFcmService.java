package co.za.iswi.telecomtest;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class TestFcmService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(RemoteMessage message) {
        String callerName = message.getData().get("callerName");
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "FCM Test Caller";
        }
        IncomingCallLauncher.launch(this, callerName);
    }
}
