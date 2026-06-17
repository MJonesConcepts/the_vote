import '../src/sync-task'; // registers background task at module load time
import { useEffect, useState } from 'react';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { loadSession, type User } from '../src/auth-store';
import { syncNow } from '../src/sync-manager';
import { registerBackgroundSync } from '../src/sync-task';
import { startForegroundSync, stopForegroundSync } from '../src/foreground-service';
import { AuthContext } from '../src/auth-context';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [user, setUser]   = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const session = await loadSession();
      if (session?.user) {
        setUser(session.user);
        syncNow();                // immediate heartbeat regardless of service state
        startForegroundSync();   // Android: 6-min repeating foreground service
        registerBackgroundSync(); // WorkManager fallback
      }
      setReady(true);
      await SplashScreen.hideAsync();
    })();
  }, []);

  if (!ready) return null;

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <StatusBar style="light" />
      <Slot />
    </AuthContext.Provider>
  );
}
