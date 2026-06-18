import { MetadataRoute } from 'next';
import { shouldSkipLocalServerFetch } from '@/lib/serverFetch';

const BASE     = 'https://home.iswi.co.za';
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://api-staging.iswi.co.za/api/v1';

async function fetchJson(url: string) {
  if (shouldSkipLocalServerFetch(url)) return null;
  try {
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE,                        lastModified: now, changeFrequency: 'daily',   priority: 1.0 },
    { url: `${BASE}/feed/explore`,      lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${BASE}/propositions`,      lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${BASE}/ballot-box`,        lastModified: now, changeFrequency: 'hourly',  priority: 0.8 },
    { url: `${BASE}/communities`,       lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${BASE}/drafts`,            lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${BASE}/the-floor`,         lastModified: now, changeFrequency: 'daily',   priority: 0.7 },
    { url: `${BASE}/primers`,           lastModified: now, changeFrequency: 'daily',   priority: 0.7 },
    { url: `${BASE}/transparency`,      lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/iswi-linc`,         lastModified: now, changeFrequency: 'hourly',  priority: 0.7 },
    { url: `${BASE}/search`,            lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];

  const [postsData, propsData, communitiesData, primersData] = await Promise.all([
    fetchJson(`${API_BASE}/posts?limit=200&sort=latest`),
    fetchJson(`${API_BASE}/propositions?limit=200`),
    fetchJson(`${API_BASE}/communities?limit=100`),
    fetchJson(`${API_BASE}/primers?limit=100`),
  ]);

  const postRoutes: MetadataRoute.Sitemap = (postsData?.data ?? []).map(
    (p: { id: string; updatedAt?: string; createdAt?: string }) => ({
      url: `${BASE}/posts/${p.id}`,
      lastModified: p.updatedAt ?? p.createdAt ?? now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })
  );

  const propositionRoutes: MetadataRoute.Sitemap = (propsData?.data ?? []).map(
    (p: { id: string; updatedAt?: string; createdAt?: string }) => ({
      url: `${BASE}/propositions/${p.id}`,
      lastModified: p.updatedAt ?? p.createdAt ?? now,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })
  );

  const communityRoutes: MetadataRoute.Sitemap = (communitiesData?.data ?? []).map(
    (c: { id: string; updatedAt?: string }) => ({
      url: `${BASE}/communities/${c.id}`,
      lastModified: c.updatedAt ?? now,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })
  );

  const primerRoutes: MetadataRoute.Sitemap = (primersData?.data ?? []).map(
    (p: { id: string; updatedAt?: string }) => ({
      url: `${BASE}/primers/${p.id}`,
      lastModified: p.updatedAt ?? now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })
  );

  return [...staticRoutes, ...postRoutes, ...propositionRoutes, ...communityRoutes, ...primerRoutes];
}
