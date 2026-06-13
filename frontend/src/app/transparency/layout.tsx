import { Metadata } from 'next';
import AppLayout from '@/components/layout/AppLayout';

export const metadata: Metadata = {
  title: 'Current Policies | Iswi-Linc',
  description:
    'Current Iswi policies, including Terms and Conditions, Privacy Policy, and account and data deletion instructions.',
  openGraph: {
    title: 'Current Policies | Iswi-Linc',
    description: 'Terms, privacy, and account deletion information for Iswi users.',
    url: 'https://iswi.co.za/transparency',
    images: [{ url: '/share/iswi-linc_logo.png', alt: 'Iswi-Linc current policies' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Current Policies | Iswi-Linc',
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
