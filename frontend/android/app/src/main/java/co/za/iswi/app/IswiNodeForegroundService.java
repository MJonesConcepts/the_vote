package co.iswi_linc.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.TimeZone;
import java.util.UUID;

public class IswiNodeForegroundService extends Service {
    static final String ACTION_START = "co.iswi_linc.app.node.START";
    static final String ACTION_STOP = "co.iswi_linc.app.node.STOP";
    static final String ACTION_SYNC = "co.iswi_linc.app.node.SYNC";
    static final String CHANNEL_NODE = "iswi_linc_node_v1";

    private static final String TAG = "IswiNode";
    private static final int NODE_NOTIFICATION_ID = 8501;
    private static final long SYNC_INTERVAL_MS = 6 * 60 * 1000;

    static final String KEY_NODE_ENABLED = "iswi_node_enabled";
    static final String KEY_NODE_ID = "iswi_node_id";
    static final String KEY_CHAIN_URL = "iswi_chain_url";
    static final String KEY_NODE_SYNCING = "iswi_node_syncing";
    static final String KEY_NODE_LAST_SYNC_AT = "iswi_node_last_sync_at";
    static final String KEY_NODE_LAST_ERROR = "iswi_node_last_error";
    static final String KEY_NODE_LAST_VALID = "iswi_node_last_valid";
    static final String KEY_NODE_HEADER_COUNT = "iswi_node_header_count";
    static final String KEY_NODE_TIP_INDEX = "iswi_node_tip_index";
    static final String KEY_NODE_TAMPERED_INDEX = "iswi_node_tampered_index";

    private final Object syncLock = new Object();
    private HandlerThread workerThread;
    private Handler worker;
    private final Runnable periodicSync = new Runnable() {
        @Override
        public void run() {
            syncNow();
            if (worker != null && prefs().getBoolean(KEY_NODE_ENABLED, false)) {
                worker.postDelayed(this, SYNC_INTERVAL_MS);
            }
        }
    };

    static void setEnabled(Context context, boolean enabled) {
        SharedPreferences prefs = IswiCallStore.prefs(context);
        prefs.edit().putBoolean(KEY_NODE_ENABLED, enabled).apply();
        Intent intent = new Intent(context, IswiNodeForegroundService.class);
        intent.setAction(enabled ? ACTION_START : ACTION_STOP);
        if (enabled) {
            ContextCompat.startForegroundService(context.getApplicationContext(), intent);
        } else {
            try {
                context.getApplicationContext().startService(intent);
            } catch (Exception ignored) {
                // If it is not running, the persisted disabled state is enough.
            }
        }
    }

    static void syncOnce(Context context) {
        Intent intent = new Intent(context, IswiNodeForegroundService.class);
        intent.setAction(ACTION_SYNC);
        ContextCompat.startForegroundService(context.getApplicationContext(), intent);
    }

    static JSONObject getStatus(Context context) throws Exception {
        SharedPreferences prefs = IswiCallStore.prefs(context);
        IswiNodeStore store = new IswiNodeStore(context);
        JSONObject status = new JSONObject();
        status.put("available", true);
        status.put("enabled", prefs.getBoolean(KEY_NODE_ENABLED, false));
        status.put("syncing", prefs.getBoolean(KEY_NODE_SYNCING, false));
        status.put("nodeId", getOrCreateNodeId(context));
        status.put("apiUrl", prefs.getString(IswiCallStore.KEY_API_URL, ""));
        status.put("chainUrl", getChainUrl(context));
        status.put("lastSyncAt", prefs.getLong(KEY_NODE_LAST_SYNC_AT, 0));
        status.put("lastError", prefs.getString(KEY_NODE_LAST_ERROR, ""));
        status.put("valid", prefs.getBoolean(KEY_NODE_LAST_VALID, true));
        status.put("headerCount", Math.max(prefs.getInt(KEY_NODE_HEADER_COUNT, 0), store.getCount()));
        status.put("tipIndex", Math.max(prefs.getInt(KEY_NODE_TIP_INDEX, -1), store.getTipIndex()));
        int tampered = prefs.getInt(KEY_NODE_TAMPERED_INDEX, -1);
        status.put("tampered", tampered < 0 ? JSONObject.NULL : tampered);
        status.put("intervalMs", SYNC_INTERVAL_MS);
        status.put("sdk", Build.VERSION.SDK_INT);
        return status;
    }

    static String getOrCreateNodeId(Context context) {
        SharedPreferences prefs = IswiCallStore.prefs(context);
        String existing = prefs.getString(KEY_NODE_ID, "");
        if (existing != null && !existing.isEmpty()) return existing;
        String created = "android-" + UUID.randomUUID();
        prefs.edit().putString(KEY_NODE_ID, created).apply();
        return created;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        workerThread = new HandlerThread("IswiNodeSync");
        workerThread.start();
        worker = new Handler(workerThread.getLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? "" : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopNode();
            return START_NOT_STICKY;
        }

        ensureNodeChannel();
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NODE_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NODE_NOTIFICATION_ID, notification);
        }

        if (ACTION_SYNC.equals(action)) {
            if (worker != null) worker.post(this::syncNow);
            return START_NOT_STICKY;
        }

        prefs().edit().putBoolean(KEY_NODE_ENABLED, true).apply();
        if (worker != null) {
            worker.removeCallbacks(periodicSync);
            worker.post(periodicSync);
        }
        return START_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        if (worker != null) worker.removeCallbacksAndMessages(null);
        if (workerThread != null) workerThread.quitSafely();
        super.onDestroy();
    }

    private void syncNow() {
        synchronized (syncLock) {
            SharedPreferences prefs = prefs();
            prefs.edit().putBoolean(KEY_NODE_SYNCING, true).putString(KEY_NODE_LAST_ERROR, "").apply();
            try {
                IswiNodeStore store = new IswiNodeStore(this);
                syncHeaders(store);
                IswiNodeStore.VerifyResult result = store.verifyChain();
                sendHeartbeat();
                prefs.edit()
                    .putBoolean(KEY_NODE_LAST_VALID, result.valid)
                    .putInt(KEY_NODE_HEADER_COUNT, result.length)
                    .putInt(KEY_NODE_TIP_INDEX, store.getTipIndex())
                    .putInt(KEY_NODE_TAMPERED_INDEX, result.tampered == null ? -1 : result.tampered)
                    .putString(KEY_NODE_LAST_ERROR, result.valid ? "" : result.reason)
                    .putLong(KEY_NODE_LAST_SYNC_AT, System.currentTimeMillis())
                    .apply();
                Log.i(TAG, "Node sync complete valid=" + result.valid + " headers=" + result.length);
            } catch (Exception error) {
                prefs.edit()
                    .putString(KEY_NODE_LAST_ERROR, error.getMessage() == null ? "Sync failed" : error.getMessage())
                    .putLong(KEY_NODE_LAST_SYNC_AT, System.currentTimeMillis())
                    .apply();
                Log.w(TAG, "Node sync failed", error);
            } finally {
                prefs.edit().putBoolean(KEY_NODE_SYNCING, false).apply();
            }
        }
    }

    private void syncHeaders(IswiNodeStore store) throws Exception {
        int since = store.getTipIndex() + 1;
        int page = 1;
        while (true) {
            JSONObject json = getJson(getChainUrl(this) + "/headers?since=" + since + "&page=" + page + "&limit=500");
            JSONArray batch = json.optJSONArray("data");
            if (batch == null || batch.length() == 0) return;
            store.insertHeaders(batch);
            int totalPages = json.optInt("totalPages", page);
            if (page >= totalPages) return;
            page++;
        }
    }

    private void sendHeartbeat() throws Exception {
        String apiUrl = prefs().getString(IswiCallStore.KEY_API_URL, "");
        if (apiUrl == null || apiUrl.isEmpty()) apiUrl = "https://api.iswi.co.za/api/v1";
        JSONObject body = new JSONObject();
        body.put("nodeId", getOrCreateNodeId(this));
        body.put("computeType", "mobile");
        body.put("version", appVersion());
        body.put("timezone", TimeZone.getDefault().getID());
        postJson(apiUrl + "/nodes/heartbeat", body);
    }

    private static String getChainUrl(Context context) {
        SharedPreferences prefs = IswiCallStore.prefs(context);
        String apiUrl = prefs.getString(IswiCallStore.KEY_API_URL, "");
        String apiChainUrl = chainUrlForApiUrl(apiUrl);
        if (!apiChainUrl.isEmpty()) {
            String explicit = prefs.getString(KEY_CHAIN_URL, "");
            if (!apiChainUrl.equals(explicit)) {
                prefs.edit().putString(KEY_CHAIN_URL, apiChainUrl).apply();
            }
            return apiChainUrl;
        }

        String explicit = prefs.getString(KEY_CHAIN_URL, "");
        if (explicit != null && !explicit.isEmpty()) {
            String normalized = normalizeChainUrl(explicit);
            if (!normalized.equals(explicit)) {
                prefs.edit().putString(KEY_CHAIN_URL, normalized).apply();
            }
            return normalized;
        }
        return "https://api.iswi.co.za/blockchain";
    }

    static void migrateChainUrlForApi(Context context, String apiUrl) {
        String apiChainUrl = chainUrlForApiUrl(apiUrl);
        if (!apiChainUrl.isEmpty()) {
            IswiCallStore.prefs(context).edit().putString(KEY_CHAIN_URL, apiChainUrl).apply();
        }
    }

    static String normalizeChainUrlForApi(String value, String apiUrl) {
        String apiChainUrl = chainUrlForApiUrl(apiUrl);
        if (!apiChainUrl.isEmpty()) return apiChainUrl;
        return normalizeChainUrl(value);
    }

    private static String chainUrlForApiUrl(String apiUrl) {
        if (apiUrl != null && apiUrl.contains("api-staging.iswi.co.za")) return "https://api-staging.iswi.co.za/blockchain";
        if (apiUrl != null && apiUrl.contains("api.iswi.co.za")) return "https://api.iswi.co.za/blockchain";
        return "";
    }

    static String normalizeChainUrl(String value) {
        String normalized = trimSlash(value == null ? "" : value);
        if (
            normalized.contains("chain-staging.iswi.co.za") ||
            normalized.contains("chain-stanging.iswi.co.za") ||
            normalized.equals("https://staging-chain.iswi.co.za")
        ) {
            return "https://api-staging.iswi.co.za/blockchain";
        }
        if (normalized.equals("https://chain.iswi.co.za")) {
            return "https://api.iswi.co.za/blockchain";
        }
        return normalized;
    }

    private JSONObject getJson(String url) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(20000);
        return readJsonResponse(connection);
    }

    private void postJson(String url, JSONObject body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(20000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json");
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream output = connection.getOutputStream()) {
            output.write(bytes);
        }
        readJsonResponse(connection);
    }

    private JSONObject readJsonResponse(HttpURLConnection connection) throws Exception {
        int status = connection.getResponseCode();
        BufferedReader reader = new BufferedReader(new InputStreamReader(
            status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream(),
            StandardCharsets.UTF_8
        ));
        StringBuilder builder = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) builder.append(line);
        if (status < 200 || status >= 300) {
            throw new IllegalStateException("HTTP " + status + ": " + builder);
        }
        return new JSONObject(builder.toString());
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            30,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_NODE)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("Iswi-Linc node active")
            .setContentText("Verifying the chain on this device")
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent)
            .build();
    }

    private void ensureNodeChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(CHANNEL_NODE) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_NODE,
            "Iswi-Linc node",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Background chain verification status");
        channel.enableVibration(false);
        manager.createNotificationChannel(channel);
    }

    private void stopNode() {
        prefs().edit()
            .putBoolean(KEY_NODE_ENABLED, false)
            .putBoolean(KEY_NODE_SYNCING, false)
            .apply();
        if (worker != null) worker.removeCallbacks(periodicSync);
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private SharedPreferences prefs() {
        return IswiCallStore.prefs(this);
    }

    private String appVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception ignored) {
            return "1.0.0";
        }
    }

    private static String trimSlash(String value) {
        String trimmed = value.trim();
        while (trimmed.endsWith("/")) trimmed = trimmed.substring(0, trimmed.length() - 1);
        return trimmed;
    }
}
