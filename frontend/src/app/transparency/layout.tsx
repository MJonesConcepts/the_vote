import { Metadata } from 'next';
import AppLayout from '@/components/layout/AppLayout';

export const metadata: Metadata = {
  title: 'The Chain | Transparent Blockchain Ledger',
  description:
    'Every vote, post, and civic action on Iswi is cryptographically recorded on a public blockchain. Browse the full audit trail and independently verify that no record has ever been altered.',
  openGraph: {
    title: 'The Chain | Iswi | Transparent Civic Blockchain',
    description: 'Publicly verifiable record of all civic actions on Iswi. Every vote anchored on-chain; browse and verify independently.',
    url: 'https://home.iswi.co.za/transparency',
    images: [{ url: '/share/share_thumb.png', alt: 'Iswi blockchain transparency ledger' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'The Chain | Iswi',
    description: 'Publicly verifiable civic blockchain | every vote recorded and tamper-proof.',
  },
  alternates: { canonical: 'https://home.iswi.co.za/transparency' },
};

export default function TransparencyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
