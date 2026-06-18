import { Metadata } from 'next';
import PropositionDetailClient from './PropositionDetailClient';
import { shouldSkipLocalServerFetch } from '@/lib/serverFetch';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://api-staging.iswi.co.za/api/v1';

export async function generateMetadata(
  { params }: { params: { id: string } }
): Promise<Metadata> {
  try {
    const url = `${API}/propositions/${params.id}`;
    if (shouldSkipLocalServerFetch(url)) return { title: 'Proposition | Iswi-Linc' };
    const res  = await fetch(url, { next: { revalidate: 1800 } });
    if (!res.ok) throw new Error();
    const json = await res.json();
    const prop = json.data ?? json;

    const title   = prop.title ?? 'Proposition on Iswi';
    const excerpt = (prop.description ?? '').replace(/<[^>]+>/g, '').slice(0, 160);
    const status  = prop.status ? ` · ${prop.status}` : '';

    return {
      title,
      description: excerpt || `Vote on "${title}" | A civic proposition on Iswi, Africa's transparent voting platform.`,
      openGraph: {
        title: `${title}${status} | Iswi-Linc`,
        description: excerpt || `Exercise your Power | Vote On-Chain. Every vote is publicly verifiable.`,
        url: `https://home.iswi.co.za/propositions/${params.id}`,
        type: 'article',
        publishedTime: prop.createdAt,
        images: [{ url: '/share/iswi-linc_logo.png', alt: title }],
      },
      twitter: {
        card: 'summary_large_image',
        title: `${title} | Iswi-Linc`,
        description: excerpt || 'Exercise your Power | Vote On-Chain.',
        images: ['/share/iswi-linc_logo.png'],
      },
      alternates: { canonical: `https://home.iswi.co.za/propositions/${params.id}` },
    };
  } catch {
    return { title: 'Proposition | Iswi-Linc' };
  }
}

export default async function PropositionDetailPage({ params }: { params: { id: string } }) {
  let jsonLd = null;
  try {
    const url = `${API}/propositions/${params.id}`;
    if (!shouldSkipLocalServerFetch(url)) {
    const res  = await fetch(url, { next: { revalidate: 1800 } });
    if (res.ok) {
      const json = await res.json();
      const prop = json.data ?? json;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'DiscussionForumPosting',
        headline: prop.title,
        text: (prop.description ?? '').replace(/<[^>]+>/g, '').slice(0, 500),
        url: `https://home.iswi.co.za/propositions/${params.id}`,
        datePublished: prop.createdAt,
        dateModified: prop.updatedAt ?? prop.createdAt,
        author: {
          '@type': 'Person',
          name: prop.author?.displayName ?? prop.author?.username ?? 'Iswi member',
        },
        interactionStatistic: {
          '@type': 'InteractionCounter',
          interactionType: 'https://schema.org/VoteAction',
          userInteractionCount: prop.voteCount ?? 0,
        },
        publisher: {
          '@type': 'Organization',
          name: 'Iswi-Linc',
          url: 'https://home.iswi.co.za',
        },
      };
    }
    }
  } catch { /* non-critical */ }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <PropositionDetailClient />
    </>
  );
}
