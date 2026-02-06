import PlaylistDetailClient from './PlaylistDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.playlists;
}

export default function PlaylistDetailPage() {
  return <PlaylistDetailClient />;
}
