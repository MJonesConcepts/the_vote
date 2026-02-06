import PrimerDetailClient from './PrimerDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.primers;
}

export default function PrimerDetailPage() {
  return <PrimerDetailClient />;
}
