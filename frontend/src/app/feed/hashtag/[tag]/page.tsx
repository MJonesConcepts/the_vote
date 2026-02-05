import HashtagFeedClient from './HashtagFeedClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function HashtagFeedPage() {
  return <HashtagFeedClient />;
}
