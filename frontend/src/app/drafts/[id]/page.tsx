import DraftDetailClient from './DraftDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.drafts;
}

export default function DraftDetailPage() {
  return <DraftDetailClient />;
}
