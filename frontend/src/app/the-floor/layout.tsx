import { Metadata } from 'next';
import TheFloorShell from './TheFloorShell';

export const metadata: Metadata = {
  title: 'The Floor',
  description: 'Public civic video discussions on Iswi. Watch, share, and engage with community voices on a 100% transparent platform that works for you.',
  alternates: { canonical: 'https://home.iswi.co.za/the-floor' },
};

export default function TheFloorLayout({ children }: { children: React.ReactNode }) {
  return <TheFloorShell>{children}</TheFloorShell>;
}
