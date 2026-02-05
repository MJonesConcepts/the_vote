import PropositionDetailClient from './PropositionDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function PropositionDetailPage() {
  return <PropositionDetailClient />;
}
