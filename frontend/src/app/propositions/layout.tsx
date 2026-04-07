'use client';

import AppLayout from '@/components/layout/AppLayout';

export default function PropositionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
