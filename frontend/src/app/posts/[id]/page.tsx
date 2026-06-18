import { Metadata } from 'next';
import PostDetailClient from './PostDetailClient';
import { shouldSkipLocalServerFetch } from '@/lib/serverFetch';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://api-staging.iswi.co.za/api/v1';

export async function generateMetadata(
  { params }: { params: { id: string } }
): Promise<Metadata> {
  try {
    const url = `${API}/posts/${params.id}`;
    if (shouldSkipLocalServerFetch(url)) return { title: 'Post | Iswi-Linc' };
    const res  = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error();
    const json = await res.json();
    const post = json.data ?? json;

    const author  = post.author?.displayName ?? post.author?.username ?? 'Iswi member';
    const title   = post.title ?? 'Post on Iswi';
    const excerpt = (post.content ?? '').replace(/<[^>]+>/g, '').slice(0, 160);
    const image   = post.coverImage ?? '/share/iswi-linc_logo.png';

    return {
      title,
      description: excerpt || `${author} shared a post on Iswi, Africa's civic engagement platform.`,
      openGraph: {
        title: `${title} | Iswi-Linc`,
        description: excerpt,
        url: `https://home.iswi.co.za/posts/${params.id}`,
        type: 'article',
        publishedTime: post.createdAt,
        modifiedTime: post.updatedAt,
        authors: [author],
        images: [{ url: image, alt: title }],
      },
      twitter: {
        card: 'summary_large_image',
        title: `${title} | Iswi-Linc`,
        description: excerpt,
        images: [image],
      },
      alternates: { canonical: `https://home.iswi.co.za/posts/${params.id}` },
    };
  } catch {
    return { title: 'Post | Iswi-Linc' };
  }
}

export default async function PostDetailPage({ params }: { params: { id: string } }) {
  let jsonLd = null;
  try {
    const url = `${API}/posts/${params.id}`;
    if (!shouldSkipLocalServerFetch(url)) {
    const res  = await fetch(url, { next: { revalidate: 3600 } });
    if (res.ok) {
      const json = await res.json();
      const post = json.data ?? json;
      const author = post.author?.displayName ?? post.author?.username ?? 'Iswi member';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: post.title ?? 'Post on Iswi',
        description: (post.content ?? '').replace(/<[^>]+>/g, '').slice(0, 200),
        url: `https://home.iswi.co.za/posts/${params.id}`,
        datePublished: post.createdAt,
        dateModified: post.updatedAt ?? post.createdAt,
        author: { '@type': 'Person', name: author },
        publisher: {
          '@type': 'Organization',
          name: 'Iswi-Linc',
          url: 'https://home.iswi.co.za',
          logo: { '@type': 'ImageObject', url: 'https://home.iswi.co.za/share/iswi-linc_logo.png' },
        },
        image: post.coverImage ?? 'https://home.iswi.co.za/share/iswi-linc_logo.png',
        mainEntityOfPage: { '@type': 'WebPage', '@id': `https://home.iswi.co.za/posts/${params.id}` },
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
      <PostDetailClient />
    </>
  );
}
