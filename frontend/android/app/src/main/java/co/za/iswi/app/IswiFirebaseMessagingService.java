package co.za.iswi.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class IswiFirebaseMessagingService extends FirebaseMessagingService {
    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        IswiCallManager.saveFcmToken(this, token);
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        if (data == null || data.isEmpty()) return;

        String event = data.get("event");
        String conversationId = data.get("conversationId");
        if ("call:end".equals(event)) {
            IswiCallManager.handleCallEnd(this, conversationId);
            return;
        }
        if (!"call:invite".equals(event) && event != null && !event.isEmpty()) return;

        IswiCallManager.handleCallInvite(
            this,
            data.get("callerName"),
            data.get("callerId"),
            conversationId,
            data.get("mode")
        );
    }
}
