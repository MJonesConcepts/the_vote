'use client';

import { useEffect, useState } from 'react';
import { subscribeToasts } from '@/lib/toast';

type ToastItem = {
  id: string;
  message: string;
  duration?: number;
};

export default function ToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    return subscribeToasts((toast) => {
      setToasts((prev) => [...prev, toast]);

      const timeout = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, toast.duration ?? 2500);

      return () => window.clearTimeout(timeout);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in"
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
