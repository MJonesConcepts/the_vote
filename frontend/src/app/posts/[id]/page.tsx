import PostDetailClient from './PostDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.posts;
}

export default function PostDetailPage() {
  return <PostDetailClient />;
}
