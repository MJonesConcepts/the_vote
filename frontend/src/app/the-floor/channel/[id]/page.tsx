import ChannelDetailClient from './ChannelDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function ChannelDetailPage() {
  return <ChannelDetailClient />;
}
