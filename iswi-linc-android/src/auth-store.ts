import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'iswi_session';

export interface User {
  id: string;
  username: string;
  email: string;
  displayName?: string;
}

export interface Session {
  user: User;
  accessToken: string;
  refreshToken: string;
}

let _cached: Session | null = null;

export async function saveSession(session: Session): Promise<void> {
  _cached = session;
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function loadSession(): Promise<Session | null> {
  if (_cached) return _cached;
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    _cached = raw ? JSON.parse(raw) : null;
    return _cached;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  _cached = null;
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export function getCachedSession(): Session | null {
  return _cached;
}
