import { Metadata } from 'next';
import AppLayout from '@/components/layout/AppLayout';

export const metadata: Metadata = {
  title: 'Current Policies | Iswi',
  description:
    'Current Iswi policies, including Terms and Conditions, Privacy Policy, and account and data deletion instructions.',
  openGraph: {
    title: 'Current Policies | Iswi',
    description: 'Terms, privacy, and account deletion information for Iswi users.',
    url: 'https://iswi.co.za/transparency',
    images: [{ url: '/share/iswi-og.png', alt: 'Iswi current policies' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Current Policies | Iswi',
    description: 'Terms, privacy, and account deletion information for Iswi users.',
  },
  alternates: { canonical: 'https://iswi.co.za/transparency' },
};

export default function TransparencyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout showRightSidebar={true}>{children}</AppLayout>;
}
