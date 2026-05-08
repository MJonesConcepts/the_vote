import { Metadata } from 'next';
import PostDetailClient from './PostDetailClient';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.iswi.co.za/api/v1';

export async function generateMetadata(
  { params }: { params: { id: string } }
): Promise<Metadata> {
  try {
    const res  = await fetch(`${API}/posts/${params.id}`, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error();
    const json = await res.json();
    const post = json.data ?? json;

    const author  = post.author?.displayName ?? post.author?.username ?? 'Iswi member';
    const title   = post.title ?? 'Post on Iswi';
    const excerpt = (post.content ?? '').replace(/<[^>]+>/g, '').slice(0, 160);
    const image   = post.coverImage ?? '/share/share_thumb.png';

    return {
      title,
      description: excerpt || `${author} shared a post on Iswi, Africa's civic engagement platform.`,
      openGraph: {
        title: `${title} | Iswi`,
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
        title: `${title} | Iswi`,
        description: excerpt,
        images: [image],
      },
      alternates: { canonical: `https://home.iswi.co.za/posts/${params.id}` },
    };
  } catch {
    return { title: 'Post | Iswi' };
  }
}

export default function PostDetailPage() {
  return <PostDetailClient />;
}
