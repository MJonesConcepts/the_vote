import WatchVideoClient from './WatchVideoClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.videos;
}

export default function WatchVideoPage() {
  return <WatchVideoClient />;
}
