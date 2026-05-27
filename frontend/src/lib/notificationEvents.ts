export const NOTIFICATION_COUNT_EVENT = 'iswi:notification-count-change';

export type NotificationCountDetail = {
  delta?: number;
  count?: number;
};

export function emitNotificationCountChange(detail: NotificationCountDetail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<NotificationCountDetail>(NOTIFICATION_COUNT_EVENT, { detail }));
}
