import type { ReactNode } from 'react';

export default function TheFloorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen relative">
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: '#0c1412',
          zIndex: 0,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
