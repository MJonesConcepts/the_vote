import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import { syncNow } from './sync-manager';

export const SYNC_TASK_NAME = 'iswi-chain-sync';

// Must be defined at module load time — before any component renders
TaskManager.defineTask(SYNC_TASK_NAME, async () => {
  try {
    await syncNow();
    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch {
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

export async function registerBackgroundSync(): Promise<void> {
  const status = await BackgroundFetch.getStatusAsync();
  if (
    status === BackgroundFetch.BackgroundFetchStatus.Restricted ||
    status === BackgroundFetch.BackgroundFetchStatus.Denied
  ) return;

  const registered = await TaskManager.isTaskRegisteredAsync(SYNC_TASK_NAME);
  if (!registered) {
    await BackgroundFetch.registerTaskAsync(SYNC_TASK_NAME, {
      minimumInterval: 15 * 60, // Android WorkManager minimum
      stopOnTerminate: false,
      startOnBoot: true,
    });
  }
}
