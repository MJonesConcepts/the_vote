'use client';

import  AppLayout  from '@/components/layout/AppLayout';

export default function BallotBoxLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
