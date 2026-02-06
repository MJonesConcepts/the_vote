import PropositionDetailClient from './PropositionDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.propositions;
}

export default function PropositionDetailPage() {
  return <PropositionDetailClient />;
}
