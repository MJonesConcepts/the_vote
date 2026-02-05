import PostDetailClient from './PostDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function PostDetailPage() {
  return <PostDetailClient />;
}
