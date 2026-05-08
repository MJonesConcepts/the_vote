import { Metadata } from 'next';
import CommunityLayout from '@/components/layout/CommunityLayout';

export const metadata: Metadata = {
  title: 'Communities',
  description: 'Join transparent civic communities on Iswi. Debate issues, propose policy, and vote on a 100% transparent social-civic platform that works for you, not against you.',
  alternates: { canonical: 'https://home.iswi.co.za/communities' },
};

export default function CommunitiesLayout({ children }: { children: React.ReactNode }) {
  return <CommunityLayout>{children}</CommunityLayout>;
}
