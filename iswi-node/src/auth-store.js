import fs   from 'fs';
import path from 'path';

/**
 * AuthStore — persists login session to disk so users don't re-authenticate
 * every time they open the app.
 */
export class AuthStore {
  constructor(userDataPath) {
    this._file = path.join(userDataPath, 'session.json');
    this._data = this._load();
  }

  _load() {
    try {
      return JSON.parse(fs.readFileSync(this._file, 'utf8'));
    } catch {
      return null;
    }
  }

  save(authPayload) {
    this._data = authPayload;
    fs.writeFileSync(this._file, JSON.stringify(authPayload), 'utf8');
  }

  clear() {
    this._data = null;
    try { fs.unlinkSync(this._file); } catch { /* ok */ }
  }

  getUser()         { return this._data?.user ?? null; }
  getAccessToken()  { return this._data?.accessToken ?? null; }
  getRefreshToken() { return this._data?.refreshToken ?? null; }
}
