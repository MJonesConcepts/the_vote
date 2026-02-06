import HashtagFeedClient from './HashtagFeedClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.hashtags;
}

export default function HashtagFeedPage() {
  return <HashtagFeedClient />;
}
