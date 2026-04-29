import AppLayout from '@/components/layout/AppLayout';

export default function TheFloorLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppLayout showRightSidebar={false}>
      <div className="dark the-floor-theme h-full">{children}</div>
    </AppLayout>
  );
}
