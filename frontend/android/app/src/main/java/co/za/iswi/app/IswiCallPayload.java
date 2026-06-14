package co.iswi.app;

import android.content.Intent;

import org.json.JSONObject;

final class IswiCallPayload {
    final String callerName;
    final String callerId;
    final String conversationId;
    final String mode;
    final String createdAt;
    final boolean accepted;

    IswiCallPayload(
        String callerName,
        String callerId,
        String conversationId,
        String mode,
        String createdAt,
        boolean accepted
    ) {
        this.callerName = value(callerName);
        this.callerId = value(callerId);
        this.conversationId = value(conversationId);
        this.mode = "voice".equals(mode) ? "voice" : "video";
        this.createdAt = value(createdAt).isEmpty() ? String.valueOf(System.currentTimeMillis()) : createdAt;
        this.accepted = accepted;
    }

    static IswiCallPayload fromIntent(Intent intent) {
        if (intent == null) return null;
        String callerId = intent.getStringExtra("callerId");
        String conversationId = intent.getStringExtra("conversationId");
        if (value(callerId).isEmpty() || value(conversationId).isEmpty()) return null;
        return new IswiCallPayload(
            intent.getStringExtra("callerName"),
            callerId,
            conversationId,
            intent.getStringExtra("mode"),
            intent.getStringExtra("createdAt"),
            intent.getBooleanExtra("accepted", false)
        );
    }

    Intent putInto(Intent intent) {
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerId", callerId);
        intent.putExtra("conversationId", conversationId);
        intent.putExtra("mode", mode);
        intent.putExtra("createdAt", createdAt);
        intent.putExtra("accepted", accepted);
        return intent;
    }

    IswiCallPayload withAccepted(boolean nextAccepted) {
        return new IswiCallPayload(callerName, callerId, conversationId, mode, createdAt, nextAccepted);
    }

    String toJson() {
        try {
            JSONObject payload = new JSONObject();
            payload.put("callerName", callerName);
            payload.put("fromUserId", callerId);
            payload.put("callerId", callerId);
            payload.put("conversationId", conversationId);
            payload.put("mode", mode);
            payload.put("createdAt", createdAt);
            payload.put("accepted", accepted);
            return payload.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String value(String input) {
        return input == null ? "" : input.trim();
    }
}
