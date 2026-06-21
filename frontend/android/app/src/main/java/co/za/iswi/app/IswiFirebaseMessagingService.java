package co.iswi_linc.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class IswiFirebaseMessagingService extends FirebaseMessagingService {
    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        IswiCallStore.saveFcmToken(this, token);
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        if (data == null || data.isEmpty()) return;

        String event = data.get("event");
        if ("call:end".equals(event)) {
            IswiCallForegroundService.endIncoming(this, data.get("conversationId"));
            return;
        }
        if (!"call:invite".equals(event) && event != null && !event.isEmpty()) return;

        IswiCallForegroundService.startIncoming(this, new IswiCallPayload(
            data.get("callerName"),
            data.get("callerId"),
            data.get("conversationId"),
            data.get("mode"),
            data.get("createdAt"),
            false
        ));
    }
}
