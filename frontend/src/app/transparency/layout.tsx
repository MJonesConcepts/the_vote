import AppLayout from '@/components/layout/AppLayout';

export default function TransparencyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
