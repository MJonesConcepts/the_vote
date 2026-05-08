import { Metadata } from 'next';
import AppLayout from '@/components/layout/AppLayout';

export const metadata: Metadata = {
  title: 'Community Proposals',
  description: 'Browse and contribute to community proposals on Iswi. Shape civic policy before it becomes a proposition; every proposal is public and on-chain verifiable.',
  alternates: { canonical: 'https://home.iswi.co.za/drafts' },
};

export default function DraftsLayout({ children }: { children: React.ReactNode }) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
