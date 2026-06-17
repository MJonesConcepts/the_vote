import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Iswi-Linc | Verification Node Explorer',
  icons: { icon: '/iswi-linc-icon.png' },
};

export default function NodesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
