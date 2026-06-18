import { Metadata } from 'next';
import ProfileClient from './ProfileClient';
import { shouldSkipLocalServerFetch } from '@/lib/serverFetch';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://api-staging.iswi.co.za/api/v1';

export async function generateMetadata(
  { params }: { params: { username: string } }
): Promise<Metadata> {
  try {
    const url = `${API}/users/username/${params.username}`;
    if (shouldSkipLocalServerFetch(url)) return { title: `@${params.username} | Iswi-Linc` };
    const res  = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error();
    const json = await res.json();
    const user = json.data ?? json;

    const name   = user.displayName ?? user.username ?? params.username;
    const bio    = (user.bio ?? '').slice(0, 160);
    const avatar = user.avatar ?? '/share/iswi-linc_logo.png';

    return {
      title: `${name} (@${params.username})`,
      description: bio || `${name}'s profile on Iswi-Linc | Africa's civic engagement platform.`,
      openGraph: {
        title: `${name} on Iswi`,
        description: bio || `View ${name}'s posts, votes, and civic activity on Iswi.`,
        url: `https://home.iswi.co.za/profile/${params.username}`,
        type: 'profile',
        username: params.username,
        images: [{ url: avatar, alt: name }],
      },
      twitter: {
        card: 'summary',
        title: `${name} (@${params.username}) | Iswi-Linc`,
        description: bio || `Civic profile on Iswi.`,
        images: [avatar],
      },
      alternates: { canonical: `https://home.iswi.co.za/profile/${params.username}` },
    };
  } catch {
    return { title: `@${params.username} | Iswi-Linc` };
  }
}

export default function ProfilePage() {
  return <ProfileClient />;
}
