'use strict';

const path = require('path');
const fs   = require('fs');
const { app } = require('electron');

const FILE = path.join(app.getPath('userData'), 'agreements.json');

function hasAgreed() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!data.tcAccepted) return false;

    // Check if the app has been reinstalled since the user last agreed.
    // If the exe is newer than the agreement, consent is stale.
    const exeStat = fs.statSync(app.getPath('exe'));
    const installedAt = exeStat.mtime;
    const agreedAt    = new Date(data.savedAt);

    if (installedAt > agreedAt) return false; // reinstalled — show docs again

    return true;
  } catch {
    return false;
  }
}

function save(data) {
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FILE, JSON.stringify({ ...data, savedAt: new Date().toISOString() }, null, 2));
}

module.exports = { hasAgreed, save };
