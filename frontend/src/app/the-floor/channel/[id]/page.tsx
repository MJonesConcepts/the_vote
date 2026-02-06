import ChannelDetailClient from './ChannelDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.channels;
}

export default function ChannelDetailPage() {
  return <ChannelDetailClient />;
}
