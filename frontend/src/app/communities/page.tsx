'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { Users, Globe, Lock, MessageSquare } from 'lucide-react';
import { Card, Avatar } from '@/components/ui';
import {
  communities,
  type Community,
  type CommunityDraft,
  type CommunityPost,
  type CommunityPrimer,
  type CommunityProposition,
  type FeedItem as FeedItemType,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';

function CommunityCard({ c }: { c: Community }) {
  return (
    <Link href={`/communities/${c.id}`}>
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors cursor-pointer">
        {/* Community avatar or gradient */}
        <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-muted relative">
          {c.avatar
            ? <img src={c.avatar} alt={c.name} className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-primary font-bold text-lg">{c.name.charAt(0)}</div>
          }
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-foreground truncate">{c.name}</p>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            {c.isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {c.memberCount.toLocaleString()} members
          </p>
        </div>
      </div>
    </Link>
  );
}

function ActivityPlaceholder() {
  return (
    <Card className="p-8 text-center">
      <MessageSquare className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
      <p className="font-medium text-foreground mb-1">No recent activity</p>
      <p className="text-sm text-muted-foreground">
        Join communities to see discussions and votes from your groups here.
      </p>
    </Card>
  );
}

function DiscoverCommunitiesSection({
  mine,
  discover,
  isLoading,
  isAuthenticated,
  onCreate,
  gridClassName,
}: {
  mine: Community[];
  discover: Community[];
  isLoading: boolean;
  isAuthenticated: boolean;
  onCreate: () => void;
  gridClassName: string;
}) {
  return (
    <div>
      <h2 className="text-lg font-bold text-foreground mb-3">
        {mine.length > 0 ? 'Discover more communities' : 'Communities'}
      </h2>

      {isLoading ? (
        <div className={gridClassName}>
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-36 bg-muted/40 rounded-xl animate-pulse" />)}
        </div>
      ) : discover.length === 0 && mine.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No communities yet.</p>
          {isAuthenticated && (
            <button onClick={onCreate} className="mt-3 text-sm text-primary hover:underline">
              Create the first one
            </button>
          )}
        </Card>
      ) : (
        <div className={gridClassName}>
          {(discover.length > 0 ? discover : mine).map((c) => (
            <Link key={c.id} href={`/communities/${c.id}`}>
              <Card className="p-0 overflow-hidden hover:border-primary/40 transition-colors cursor-pointer h-full">
                {/* Cover strip */}
                <div className="h-20 bg-muted relative">
                  {c.coverImage && <img src={c.coverImage} alt="" className="w-full h-full object-cover" />}
                  <div className="absolute bottom-0 translate-y-1/2 left-4">
                    <Avatar src={c.avatar ?? undefined} name={c.name} size="md" className="ring-2 ring-card" />
                  </div>
                </div>
                <div className="pt-8 px-4 pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-foreground leading-tight line-clamp-1">{c.name}</h3>
                    {c.isPublic ? <Globe className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" /> : <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />}
                  </div>
                  {c.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{c.description}</p>}
                  <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {c.memberCount.toLocaleString()} members</span>
                    {c.role && <span className="uppercase tracking-wide text-primary font-medium">{c.role}</span>}
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function MyCommunitiesSection({
  managed,
  joined,
  isLoading,
}: {
  managed: Community[];
  joined: Community[];
  isLoading: boolean;
}) {
  const hasCommunities = managed.length > 0 || joined.length > 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-foreground mb-1">Your communities</h2>
        <p className="text-sm text-muted-foreground">Groups you manage or have joined.</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-muted/40 rounded-lg animate-pulse" />)}
        </div>
      ) : !hasCommunities ? (
        <Card className="p-8 text-center">
          <Users className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
          <p className="font-medium text-foreground mb-1">No communities yet</p>
          <p className="text-sm text-muted-foreground mb-4">
            Explore public communities to find groups to join.
          </p>
          <Link href="/communities" className="text-sm font-semibold text-primary hover:underline">
            Explore communities
          </Link>
        </Card>
      ) : (
        <>
          {managed.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-3 mb-1">Communities you manage</p>
              <div className="space-y-0.5">
                {managed.map((c) => <CommunityCard key={c.id} c={c} />)}
              </div>
            </div>
          )}

          {joined.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-3 mb-1">Communities you&apos;ve joined</p>
              <div className="space-y-0.5">
                {joined.map((c) => <CommunityCard key={c.id} c={c} />)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function asActivityItem(
  type: FeedItemType['type'],
  item: CommunityPost | CommunityPrimer | CommunityDraft | CommunityProposition
): FeedItemType {
  const count = (item as any)._count ?? {};
  const data = {
    ...(item as any),
    visibility: 'COMMUNITY',
    yayCount: count.yays ?? 0,
    nayCount: count.nays ?? 0,
    commentCount: count.comments ?? 0,
    shareCount: 0,
    hasYayed: (item as any).hasYayed ?? false,
    hasNayed: (item as any).hasNayed ?? false,
    hasBookmarked: false,
    totalVotes: type === 'proposition' ? count.votes ?? 0 : undefined,
  };

  return {
    type,
    id: item.id,
    author: item.author as any,
    createdAt: item.createdAt,
    data,
  } as FeedItemType;
}

function stripUrls(text: string) {
  return text.replace(/https?:\/\/\S+/gi, '').trim();
}

function stripUrlsFromContent(content?: string | null) {
  if (!content) return '';
  const raw = String(content);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.type === 'richtext') {
      return stripUrls(typeof parsed.text === 'string' ? parsed.text : '');
    }
  } catch {
    // Plain text content.
  }
  return stripUrls(raw);
}

export default function CommunitiesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAuthStore();

  const [allCommunities, setAllCommunities] = useState<Community[]>([]);
  const [mine, setMine] = useState<Community[]>([]);
  const [activityItems, setActivityItems] = useState<FeedItemType[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const [discoverRes, mineRes] = await Promise.all([
          communities.list(1, 30),
          isAuthenticated ? communities.getMine() : Promise.resolve(null),
        ]);
        const myCommunities = mineRes?.data ?? [];
        setAllCommunities(discoverRes.data);
        setMine(myCommunities);

        if (myCommunities.length > 0) {
          const activityGroups = await Promise.all(
            myCommunities.map(async (community) => {
              const [posts, primers, drafts, propositions] = await Promise.allSettled([
                communities.getPosts(community.id),
                communities.getPrimers(community.id),
                communities.getDrafts(community.id),
                communities.getPropositions(community.id),
              ]);

              return [
                ...(posts.status === 'fulfilled' ? posts.value.data.map((item) => asActivityItem('post', item)) : []),
                ...(primers.status === 'fulfilled' ? primers.value.data.map((item) => asActivityItem('primer', item)) : []),
                ...(drafts.status === 'fulfilled' ? drafts.value.data.map((item) => asActivityItem('draft', item)) : []),
                ...(propositions.status === 'fulfilled' ? propositions.value.data.map((item) => asActivityItem('proposition', item)) : []),
              ];
            })
          );

          setActivityItems(
            activityGroups
              .flat()
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
              .slice(0, 10)
          );
        } else {
          setActivityItems([]);
        }
      } catch { /* */ }
      finally { setIsLoading(false); }
    }
    load();
  }, [isAuthenticated]);

  const managed = mine.filter((c) => c.role === 'ADMIN');
  const joined  = mine.filter((c) => c.role !== 'ADMIN');
  const isMineView = searchParams.get('view') === 'mine';

  // Communities not in mine list (for discovery)
  const myIds = new Set(mine.map((c) => c.id));
  const discover = allCommunities.filter((c) => !myIds.has(c.id));
  const communityNames = new Map(mine.map((c) => [c.id, c.name]));
  const activityCards = activityItems.map((item) => {
    const data = (item as any).data ?? item;
    const author = data.author || item.author || {};
    const type = String(item.type || data.type || '').toLowerCase();
    const id = String(data.id || item.id || '');
    const createdAt = data.createdAt || item.createdAt;
    const content = stripUrlsFromContent(typeof data.content === 'string' ? data.content : '');
    const href =
      type === 'primer'
        ? `/primers/${encodeURIComponent(id)}`
        : type === 'draft'
          ? `/drafts/${encodeURIComponent(id)}`
          : type === 'proposition'
            ? `/propositions/${encodeURIComponent(id)}`
            : `/posts/${encodeURIComponent(id)}`;

    return {
      id: `${type}-${id}`,
      href,
      type,
      label: type === 'primer' ? 'Primer' : type === 'draft' ? 'Draft' : type === 'proposition' ? 'Proposition' : 'Post',
      authorId: String(author.id || author._id || ''),
      authorName: author.displayName || author.username || 'Unknown',
      authorUsername: author.username || '',
      authorAvatar: author.avatar || '',
      communityName: communityNames.get(data.communityId) ?? 'Community',
      time: createdAt ? formatDistanceToNow(new Date(createdAt), { addSuffix: true }) : '',
      yayCount: data.yayCount ?? 0,
      nayCount: data.nayCount ?? 0,
      voteCount: data.totalVotes ?? data._count?.votes ?? 0,
      preview: type === 'post' ? content : data.title || content,
    };
  });

  return (
    <div className="flex gap-5 max-w-5xl mx-auto px-4 py-5">

      {/* ── Left: your communities panel ── */}
      <aside className="w-72 shrink-0 hidden md:block space-y-5">

        {isAuthenticated && (
          <div className="space-y-1">
            <button
              onClick={() => router.push('/communities/new')}
              className="w-full flex items-center gap-3 px-3 py-2.5 bg-muted hover:bg-muted/80 text-foreground rounded-lg text-sm font-semibold transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-lg font-bold shrink-0">+</span>
              Create new community
            </button>
          </div>
        )}

        {!isMineView && (
          <DiscoverCommunitiesSection
            mine={mine}
            discover={discover}
            isLoading={isLoading}
            isAuthenticated={isAuthenticated}
            onCreate={() => router.push('/communities/new')}
            gridClassName="grid gap-4"
          />
        )}

        {managed.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-3 mb-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Communities you manage</p>
              <Link href="/communities?view=mine" className="text-xs text-primary hover:underline">See all</Link>
            </div>
            <div className="space-y-0.5">
              {managed.map((c) => <CommunityCard key={c.id} c={c} />)}
            </div>
          </div>
        )}

        {joined.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-3 mb-1">Communities you&apos;ve joined</p>
            <div className="space-y-0.5">
              {joined.map((c) => <CommunityCard key={c.id} c={c} />)}
            </div>
          </div>
        )}
      </aside>

      {/* ── Main: activity feed + discovery ── */}
      <div className="flex-1 min-w-0 space-y-6">
        <div className="md:hidden space-y-5">
          {isAuthenticated && (
            <button
              onClick={() => router.push('/communities/new')}
              className="w-full flex items-center gap-3 px-3 py-2.5 bg-muted hover:bg-muted/80 text-foreground rounded-lg text-sm font-semibold transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-lg font-bold shrink-0">+</span>
              Create new community
            </button>
          )}
          {!isMineView && (
            <DiscoverCommunitiesSection
              mine={mine}
              discover={discover}
              isLoading={isLoading}
              isAuthenticated={isAuthenticated}
              onCreate={() => router.push('/communities/new')}
              gridClassName="grid gap-4"
            />
          )}
        </div>

        {/* Activity feed */}
        {isMineView ? (
          <MyCommunitiesSection managed={managed} joined={joined} isLoading={isLoading} />
        ) : isAuthenticated && mine.length > 0 && (
          <div>
            <h2 className="text-lg font-bold text-foreground mb-3">Recent activity</h2>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2].map((i) => <div key={i} className="h-40 bg-muted/40 rounded-xl animate-pulse" />)}
              </div>
            ) : activityItems.length > 0 ? (
              <div className="space-y-3">
                {activityCards.map((item) => (
                  <div key={item.id} className="p-3 rounded-lg text-sm bg-muted space-y-1">
                    <div className="flex items-center gap-2">
                      <Link href={item.authorUsername ? `/profile/${encodeURIComponent(item.authorUsername)}` : '#'} className="flex items-center gap-2 flex-1 min-w-0 hover:opacity-80 transition-opacity">
                        <Avatar userId={item.authorId} src={item.authorAvatar} name={item.authorName} size="sm" className="w-7 h-7 shrink-0" />
                        <p className="font-medium text-foreground truncate">{item.authorName}</p>
                      </Link>
                      {item.time ? <p className="text-muted-foreground text-xs shrink-0">{item.time}</p> : null}
                    </div>
                    <Link href={item.href} className="block hover:opacity-80 transition-opacity">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="uppercase tracking-wide text-[10px] text-primary/80">{item.label}</span>
                        <span className="truncate">{item.communityName}</span>
                        {item.type === 'proposition' ? (
                          <>
                            <span>|</span>
                            <span>Votes {item.voteCount}</span>
                          </>
                        ) : null}
                        <span>|</span>
                        <span>Yay {item.yayCount}</span>
                        <span>|</span>
                        <span>Nay {item.nayCount}</span>
                      </div>
                      <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{item.preview}</p>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <ActivityPlaceholder />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
