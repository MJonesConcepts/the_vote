package co.iswi.app;

import com.google.firebase.messaging.FirebaseMessagingService;
public class IswiFirebaseMessagingService extends FirebaseMessagingService {
    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        IswiNativeBridge.saveFcmToken(this, token);
    }
}
