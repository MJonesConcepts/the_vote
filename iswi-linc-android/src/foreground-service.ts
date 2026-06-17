import { Platform } from 'react-native';
import VIForegroundService from '@voximplant/react-native-foreground-service';
import { syncNow } from './sync-manager';

const CHANNEL_ID  = 'iswi_linc_sync';
const SERVICE_ID  = 1001;
const INTERVAL_MS = 6 * 60 * 1000; // 6 minutes

let _timer: ReturnType<typeof setInterval> | null = null;

export async function startForegroundSync(): Promise<void> {
  if (Platform.OS !== 'android') return;

  // Always start the sync interval — this works even without the notification
  syncNow();
  if (_timer) clearInterval(_timer);
  _timer = setInterval(() => { syncNow(); }, INTERVAL_MS);

  // Foreground service notification keeps the process alive with screen off
  // If it fails (e.g. older APK without native module) the interval still runs
  // while the app is in the foreground
  try {
    const svc = VIForegroundService.getInstance();
    await svc.createNotificationChannel({
      id:              CHANNEL_ID,
      name:            'Iswi-Linc',
      description:     'Verification node active',
      enableVibration: false,
      importance:      2,
    });
    await svc.startService({
      channelId: CHANNEL_ID,
      id:        SERVICE_ID,
      title:     'Linc',
      text:      'Node active',
      icon:      'ic_launcher',
      priority:  -1,
    });
  } catch (e) {
    console.warn('[ForegroundService] notification unavailable:', e);
  }
}

export async function stopForegroundSync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (_timer) { clearInterval(_timer); _timer = null; }
  try {
    await VIForegroundService.getInstance().stopService();
  } catch { /* ignore */ }
}
