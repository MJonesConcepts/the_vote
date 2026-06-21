package co.iswi_linc.app;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONObject;

final class IswiNodeStore extends SQLiteOpenHelper {
    static final String DB_NAME = "iswi_linc_node.db";
    private static final int DB_VERSION = 1;

    IswiNodeStore(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS headers (" +
                "idx INTEGER PRIMARY KEY," +
                "timestamp TEXT NOT NULL," +
                "type TEXT NOT NULL," +
                "previous_hash TEXT NOT NULL," +
                "hash TEXT NOT NULL UNIQUE," +
                "merkle_root TEXT" +
            ")"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_headers_hash ON headers(hash)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        onCreate(db);
    }

    int getTipIndex() {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor cursor = db.rawQuery("SELECT idx FROM headers ORDER BY idx DESC LIMIT 1", null)) {
            return cursor.moveToFirst() ? cursor.getInt(0) : -1;
        }
    }

    int getCount() {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor cursor = db.rawQuery("SELECT COUNT(*) FROM headers", null)) {
            return cursor.moveToFirst() ? cursor.getInt(0) : 0;
        }
    }

    void insertHeaders(JSONArray headers) throws Exception {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (int i = 0; i < headers.length(); i++) {
                JSONObject h = headers.getJSONObject(i);
                db.execSQL(
                    "INSERT OR IGNORE INTO headers (idx, timestamp, type, previous_hash, hash, merkle_root) VALUES (?, ?, ?, ?, ?, ?)",
                    new Object[] {
                        h.optInt("index"),
                        h.optString("timestamp"),
                        h.optString("type"),
                        h.optString("previousHash"),
                        h.optString("hash"),
                        h.isNull("merkleRoot") ? null : h.optString("merkleRoot")
                    }
                );
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    VerifyResult verifyChain() {
        SQLiteDatabase db = getReadableDatabase();
        int count = 0;
        int lastIdx = -1;
        String lastHash = null;
        try (Cursor cursor = db.rawQuery("SELECT idx, previous_hash, hash FROM headers ORDER BY idx ASC", null)) {
            while (cursor.moveToNext()) {
                int idx = cursor.getInt(0);
                String previousHash = cursor.getString(1);
                String hash = cursor.getString(2);
                if (lastHash != null && !lastHash.equals(previousHash)) {
                    return new VerifyResult(false, count, idx, "Block #" + idx + " does not link to block #" + lastIdx + ".");
                }
                lastIdx = idx;
                lastHash = hash;
                count++;
            }
        }
        return new VerifyResult(true, count, null, "");
    }

    static final class VerifyResult {
        final boolean valid;
        final int length;
        final Integer tampered;
        final String reason;

        VerifyResult(boolean valid, int length, Integer tampered, String reason) {
            this.valid = valid;
            this.length = length;
            this.tampered = tampered;
            this.reason = reason;
        }
    }
}
