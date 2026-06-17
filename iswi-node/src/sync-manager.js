/**
 * SyncManager — background chain synchronisation.
 *
 * Every SYNC_INTERVAL_MS it:
 *   1. Fetches new block headers from the server (only headers since local tip)
 *   2. Verifies the full hash chain
 *   3. Fetches the current user's personal records with merkle proofs
 *
 * This runs silently in the background. The UI polls chain:status to display
 * the current state.
 */
const SYNC_INTERVAL_MS = 30_000; // 30 seconds

export class SyncManager {
  constructor(chainStore, verifier, chainUrl) {
    this.store      = chainStore;
    this.verifier   = verifier;
    this.chainUrl   = chainUrl;
    this._timer     = null;
    this._syncing   = false;
    this._userId    = null;
    this._lastError = null;
  }

  setUserId(id) {
    this._userId = id;
    // If a sync is already running it will pick up the new userId when it checks
    // _syncMyRecords; if not, schedule an immediate sync so records load right away.
    if (!this._syncing) this.syncNow();
  }
  isSyncing()   { return this._syncing; }
  getLastError() { return this._lastError; }

  async start() {
    await this.syncNow();
    this._timer = setInterval(() => this.syncNow(), SYNC_INTERVAL_MS);
  }

  stop() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  }

  async syncNow() {
    if (this._syncing) return;
    this._syncing = true;
    try {
      await this._syncHeaders();
      if (this._userId) await this._syncMyRecords();
      this._lastError = null;
    } catch (err) {
      console.error('[Sync] error:', err.message);
      this._lastError = err.message;
    } finally {
      this._syncing = false;
    }
  }

  async _syncHeaders() {
    const tip   = this.store.getTip();
    const since = tip ? tip.idx + 1 : 0;
    let   page  = 1;

    while (true) {
      const res = await fetch(
        `${this.chainUrl}/headers?since=${since}&page=${page}&limit=500`
      );
      if (!res.ok) break;

      const json = await res.json();
      const newHeaders = json.data ?? [];
      if (newHeaders.length === 0) break;

      this.store.insertHeaders(newHeaders);

      // Verify the chain after each batch
      this.verifier.verifyFull(this.store.getAllHeaders());

      if (page >= json.totalPages) break;
      page++;
    }
  }

  async _syncMyRecords() {
    if (!this._userId) return;
    const res = await fetch(
      `${this.chainUrl}/record?userId=${encodeURIComponent(this._userId)}`
    );
    if (!res.ok) return;
    const json = await res.json();
    if (json.data?.length) {
      this.store.upsertMyRecords(json.data);
    }
  }
}
