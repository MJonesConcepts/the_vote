import WatchVideoClient from './WatchVideoClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [] as Array<{ id: string }>;
}

export default function WatchVideoPage() {
  return <WatchVideoClient />;
}
