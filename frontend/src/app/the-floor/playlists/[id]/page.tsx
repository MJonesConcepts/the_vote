import PlaylistDetailClient from './PlaylistDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function PlaylistDetailPage() {
  return <PlaylistDetailClient />;
}
