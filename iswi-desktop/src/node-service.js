'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SYNC_INTERVAL_MS = 6 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30 * 1000;

function fetchWithTimeout(url, options = {}) {
  const ac = new AbortController();
  const tid = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, ac.signal])
    : ac.signal;
  return fetch(url, { ...options, signal }).finally(() => clearTimeout(tid));
}

function trimSlash(value) {
  return String(value || '').replace(/\/+$/, '');
}

function normalizeChainUrl(value) {
  const normalized = trimSlash(value);
  if (
    normalized.includes('chain-staging.iswi.co.za') ||
    normalized.includes('chain-stanging.iswi.co.za') ||
    normalized === 'https://staging-chain.iswi.co.za'
  ) {
    return 'https://api-staging.iswi.co.za/blockchain';
  }
  if (normalized === 'https://chain.iswi.co.za') {
    return 'https://api.iswi.co.za/blockchain';
  }
  return normalized;
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function hashJson(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

class DesktopNodeService {
  constructor({ userDataPath, apiUrl, chainUrl, version, logger }) {
    this.apiUrl = trimSlash(apiUrl);
    this.chainUrl = normalizeChainUrl(chainUrl);
    this.version = version || '0.1.0';
    this.log = typeof logger === 'function' ? logger : () => {};
    this.statePath = path.join(userDataPath, 'node-state.json');
    this.headersPath = path.join(userDataPath, 'chain-headers.json');
    this.timer = null;
    this.syncing = false;
    this._abortController = null;
    this._cachedHeaders = null;
    this.state = this.loadState();
    this.migrateChainState();
  }

  loadState() {
    try {
      return JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
    } catch {
      return {
        enabled: false,
        nodeId: `desktop-${crypto.randomUUID()}`,
        lastSyncAt: 0,
        lastError: '',
        valid: true,
        headerCount: 0,
        tipIndex: -1,
        tampered: null,
        chainUrl: this.chainUrl,
        chainGenesisHash: null,
      };
    }
  }

  saveState() {
    try {
      ensureDir(this.statePath);
      fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
    } catch (err) {
      this.log('saveState failed (non-fatal):', err.message);
    }
  }

  loadHeaders() {
    if (this._cachedHeaders) return this._cachedHeaders;
    try {
      const headers = JSON.parse(fs.readFileSync(this.headersPath, 'utf8'));
      this._cachedHeaders = Array.isArray(headers) ? headers : [];
    } catch {
      this._cachedHeaders = [];
    }
    return this._cachedHeaders;
  }

  saveHeaders(headers) {
    try {
      ensureDir(this.headersPath);
      const tmp = this.headersPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(headers, null, 2));
      fs.renameSync(tmp, this.headersPath);
      this._cachedHeaders = headers;
    } catch (err) {
      this.log('saveHeaders failed (non-fatal):', err.message);
    }
  }

  migrateChainState() {
    const storedUrl = this.state.chainUrl ? normalizeChainUrl(this.state.chainUrl) : '';
    const headers = this.loadHeaders();
    if (storedUrl && storedUrl !== this.chainUrl) {
      this.resetHeaderCache(`chain URL changed from ${storedUrl} to ${this.chainUrl}`);
    } else if (!storedUrl && headers.length) {
      this.resetHeaderCache('chain URL tracking was added');
    }
    this.state.chainUrl = this.chainUrl;
    this.saveState();
  }

  resetHeaderCache(reason) {
    this._cachedHeaders = [];
    for (const file of [this.headersPath, `${this.headersPath}.tmp`]) {
      try { fs.unlinkSync(file); } catch { /* absent or locked; safe to ignore */ }
    }
    this.state.valid = true;
    this.state.headerCount = 0;
    this.state.tipIndex = -1;
    this.state.tampered = null;
    this.state.lastError = '';
    this.state.chainUrl = this.chainUrl;
    this.state.chainGenesisHash = null;
    this.log(`desktop node header cache reset: ${reason}`);
  }

  async fetchHeadersPage({ since, page, limit, signal }) {
    const url = `${this.chainUrl}/headers?since=${since}&page=${page}&limit=${limit}`;
    const res = await fetchWithTimeout(url, { signal });
    if (!res.ok) throw new Error(`Header sync failed: HTTP ${res.status} - ${url}`);
    const json = await res.json();
    return {
      json,
      batch: Array.isArray(json.data) ? json.data : [],
      url,
    };
  }

  async getRemoteChainIdentity(signal) {
    const { json, batch } = await this.fetchHeadersPage({ since: 0, page: 1, limit: 1, signal });
    const genesis = batch[0] || null;
    return {
      total: Number(json.total || 0),
      genesisHash: typeof genesis?.hash === 'string' ? genesis.hash : null,
    };
  }

  getStatus() {
    const headers = this.loadHeaders();
    const tip = headers.length ? headers[headers.length - 1] : null;
    return {
      available: true,
      platform: 'desktop',
      enabled: Boolean(this.state.enabled),
      syncing: this.syncing,
      nodeId: this.state.nodeId,
      apiUrl: this.apiUrl,
      chainUrl: this.chainUrl,
      lastSyncAt: this.state.lastSyncAt || 0,
      lastError: this.state.lastError || '',
      valid: this.state.valid !== false,
      headerCount: headers.length || this.state.headerCount || 0,
      tipIndex: tip ? tip.idx : this.state.tipIndex ?? -1,
      tampered: this.state.tampered ?? null,
      intervalMs: SYNC_INTERVAL_MS,
      storeHash: hashJson(headers.map((h) => [h.idx, h.hash])),
    };
  }

  setEnabled(enabled) {
    this.state.enabled = Boolean(enabled);
    this.saveState();
    if (enabled) this.start();
    else this.stop();
    return this.getStatus();
  }

  start() {
    this.state.enabled = true;
    this.saveState();
    if (this.timer) clearInterval(this.timer);
    this.syncNow().catch((err) => this.log('initial sync error:', err.message));
    this.timer = setInterval(() => this.syncNow(), SYNC_INTERVAL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.state.enabled = false;
    this.syncing = false;
    if (this._abortController) { this._abortController.abort(); this._abortController = null; }
    this.saveState();
  }

  shutdown() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.syncing = false;
    if (this._abortController) { this._abortController.abort(); this._abortController = null; }
    this.saveState();
  }

  async syncNow() {
    if (this.syncing) return this.getStatus();
    this.syncing = true;
    this._abortController = new AbortController();
    const { signal } = this._abortController;
    this.state.lastError = '';
    this.saveState();
    try {
      const headers = await this.syncHeaders(signal);
      const result = this.verifyHeaders(headers);
      // Commit validation results before heartbeat — network issues must not discard a good sync
      this.state.valid = result.valid;
      this.state.headerCount = headers.length;
      this.state.tipIndex = headers.length ? headers[headers.length - 1].idx : -1;
      this.state.tampered = result.tampered;
      this.state.lastError = result.valid ? '' : result.reason;
      this.state.lastSyncAt = Date.now();
      if (!result.valid) {
        this.log('[WARN] desktop node tampering detected:', result.reason);
      }
      // Heartbeat is best-effort; failure does not invalidate a successful sync
      try {
        await this.sendHeartbeat(signal);
      } catch (hbErr) {
        this.log('desktop node heartbeat failed (non-fatal):', hbErr.message);
      }
      this.log('desktop node sync complete', JSON.stringify(this.getStatus()));
    } catch (error) {
      this.state.lastError = error && error.message ? error.message : 'Node sync failed';
      this.state.lastSyncAt = Date.now();
      this.log('desktop node sync failed', this.state.lastError);
    } finally {
      this.syncing = false;
      this._abortController = null;
      this.saveState();
    }
    return this.getStatus();
  }

  async syncHeaders(signal) {
    let headers = this.loadHeaders();
    const identity = await this.getRemoteChainIdentity(signal);
    const localGenesisHash = headers.length ? headers[0].hash : null;

    if (headers.length && identity.genesisHash && localGenesisHash !== identity.genesisHash) {
      this.resetHeaderCache('remote genesis does not match local cache');
      headers = [];
    } else if (headers.length && identity.total > 0 && headers.length > identity.total) {
      this.resetHeaderCache('remote chain is shorter than local cache');
      headers = [];
    }

    this.state.chainGenesisHash = identity.genesisHash;
    this.state.chainUrl = this.chainUrl;

    const seen = new Set(headers.map((h) => h.idx));
    const tip = headers.length ? headers[headers.length - 1] : null;
    const since = tip ? tip.idx + 1 : 0;
    let page = 1;

    while (true) {
      const { json, batch } = await this.fetchHeadersPage({ since, page, limit: 500, signal });
      if (!batch.length) break;
      for (const h of batch) {
        const idx = Number(h.index);
        if (Number.isNaN(idx) || seen.has(idx)) continue;
        const hash = typeof h.hash === 'string' && h.hash ? h.hash : null;
        const previousHash = typeof h.previousHash === 'string' ? h.previousHash : null;
        if (!hash || previousHash === null) {
          this.log(`[WARN] skipping header at index ${idx}: missing hash or previousHash`);
          continue;
        }
        seen.add(idx);
        headers.push({
          idx,
          timestamp: String(h.timestamp || ''),
          type: String(h.type || ''),
          previous_hash: previousHash,
          hash,
          merkle_root: h.merkleRoot ?? null,
        });
      }
      if (page >= Number(json.totalPages || page)) break;
      page += 1;
    }

    headers.sort((a, b) => a.idx - b.idx);
    this.saveHeaders(headers);
    return headers;
  }

  verifyHeaders(headers) {
    for (let i = 1; i < headers.length; i += 1) {
      if (headers[i].previous_hash !== headers[i - 1].hash) {
        return {
          valid: false,
          tampered: headers[i].idx,
          reason: `Block #${headers[i].idx} does not link to block #${headers[i - 1].idx}.`,
        };
      }
    }
    return { valid: true, tampered: null, reason: '' };
  }

  async sendHeartbeat(signal) {
    const url = `${this.apiUrl}/nodes/heartbeat`;
    const body = {
      nodeId: this.state.nodeId,
      computeType: 'desktop',
      version: this.version,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new Error(`Heartbeat failed: HTTP ${res.status} — ${url}`);
  }
}

module.exports = { DesktopNodeService, SYNC_INTERVAL_MS };
