import DraftDetailClient from './DraftDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function DraftDetailPage() {
  return <DraftDetailClient />;
}
