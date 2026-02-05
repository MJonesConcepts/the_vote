type Toast = {
  id: string;
  message: string;
  duration?: number;
};

type ToastListener = (toast: Toast) => void;

const listeners = new Set<ToastListener>();

export function showToast(message: string, duration = 2500) {
  const toast: Toast = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    message,
    duration,
  };

  listeners.forEach((listener) => listener(toast));
}

export function subscribeToasts(listener: ToastListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
