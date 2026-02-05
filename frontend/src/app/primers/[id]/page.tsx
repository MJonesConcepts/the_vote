import PrimerDetailClient from './PrimerDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function PrimerDetailPage() {
  return <PrimerDetailClient />;
}
