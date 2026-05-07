import { Metadata } from 'next';
import PropositionDetailClient from './PropositionDetailClient';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.iswi.co.za/api/v1';

export async function generateMetadata(
  { params }: { params: { id: string } }
): Promise<Metadata> {
  try {
    const res  = await fetch(`${API}/propositions/${params.id}`, { next: { revalidate: 1800 } });
    if (!res.ok) throw new Error();
    const json = await res.json();
    const prop = json.data ?? json;

    const title   = prop.title ?? 'Proposition on Iswi';
    const excerpt = (prop.description ?? '').replace(/<[^>]+>/g, '').slice(0, 160);
    const status  = prop.status ? ` · ${prop.status}` : '';

    return {
      title,
      description: excerpt || `Vote on "${title}" — a civic proposition on Iswi, Africa's transparent voting platform.`,
      openGraph: {
        title: `${title}${status} — Iswi`,
        description: excerpt || `Cast your vote on this proposition. Every vote is recorded on-chain and publicly verifiable.`,
        url: `https://home.iswi.co.za/propositions/${params.id}`,
        type: 'article',
        publishedTime: prop.createdAt,
        images: [{ url: '/share/desktop_ui.png', alt: title }],
      },
      twitter: {
        card: 'summary_large_image',
        title: `${title} | Iswi`,
        description: excerpt || 'Cast your vote — recorded on-chain.',
        images: ['/share/desktop_ui.png'],
      },
      alternates: { canonical: `https://home.iswi.co.za/propositions/${params.id}` },
    };
  } catch {
    return { title: 'Proposition | Iswi' };
  }
}

export default function PropositionDetailPage() {
  return <PropositionDetailClient />;
}
