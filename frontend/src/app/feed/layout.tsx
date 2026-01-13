import  AppLayout  from '@/components/layout/AppLayout';

export default function FeedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar>{children}</AppLayout>;
}
