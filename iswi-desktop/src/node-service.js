'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SYNC_INTERVAL_MS = 6 * 60 * 1000;

function trimSlash(value) {
  return String(value || '').replace(/\/+$/, '');
}

function normalizeChainUrl(value) {
  const normalized = trimSlash(value);
  if (
    normalized.includes('chain-staging.iswi.co.za') ||
    normalized.includes('chain-stanging.iswi.co.za')
  ) {
    return 'https://staging-chain.iswi.co.za';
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
    this.state = this.loadState();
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
      };
    }
  }

  saveState() {
    ensureDir(this.statePath);
    fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
  }

  loadHeaders() {
    try {
      const headers = JSON.parse(fs.readFileSync(this.headersPath, 'utf8'));
      return Array.isArray(headers) ? headers : [];
    } catch {
      return [];
    }
  }

  saveHeaders(headers) {
    ensureDir(this.headersPath);
    fs.writeFileSync(this.headersPath, JSON.stringify(headers, null, 2));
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
    this.syncNow();
    this.timer = setInterval(() => this.syncNow(), SYNC_INTERVAL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.state.enabled = false;
    this.syncing = false;
    this.saveState();
  }

  shutdown() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.syncing = false;
    this.saveState();
  }

  async syncNow() {
    if (this.syncing) return this.getStatus();
    this.syncing = true;
    this.state.lastError = '';
    this.saveState();
    try {
      const headers = await this.syncHeaders();
      const result = this.verifyHeaders(headers);
      await this.sendHeartbeat();
      this.state.valid = result.valid;
      this.state.headerCount = headers.length;
      this.state.tipIndex = headers.length ? headers[headers.length - 1].idx : -1;
      this.state.tampered = result.tampered;
      this.state.lastError = result.valid ? '' : result.reason;
      this.state.lastSyncAt = Date.now();
      this.log('desktop node sync complete', JSON.stringify(this.getStatus()));
    } catch (error) {
      this.state.lastError = error && error.message ? error.message : 'Node sync failed';
      this.state.lastSyncAt = Date.now();
      this.log('desktop node sync failed', this.state.lastError);
    } finally {
      this.syncing = false;
      this.saveState();
    }
    return this.getStatus();
  }

  async syncHeaders() {
    const headers = this.loadHeaders();
    const seen = new Set(headers.map((h) => h.idx));
    const tip = headers.length ? headers[headers.length - 1] : null;
    const since = tip ? tip.idx + 1 : 0;
    let page = 1;

    while (true) {
      const url = `${this.chainUrl}/headers?since=${since}&page=${page}&limit=500`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Header sync failed: HTTP ${res.status}`);
      const json = await res.json();
      const batch = Array.isArray(json.data) ? json.data : [];
      if (!batch.length) break;
      for (const h of batch) {
        const idx = Number(h.index);
        if (Number.isNaN(idx) || seen.has(idx)) continue;
        seen.add(idx);
        headers.push({
          idx,
          timestamp: String(h.timestamp || ''),
          type: String(h.type || ''),
          previous_hash: String(h.previousHash || ''),
          hash: String(h.hash || ''),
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

  async sendHeartbeat() {
    const body = {
      nodeId: this.state.nodeId,
      computeType: 'desktop',
      version: this.version,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    const res = await fetch(`${this.apiUrl}/nodes/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Heartbeat failed: HTTP ${res.status}`);
  }
}

module.exports = { DesktopNodeService, SYNC_INTERVAL_MS };
