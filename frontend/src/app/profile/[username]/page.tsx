'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { clsx } from 'clsx';
import {
  MapPin,
  Link as LinkIcon,
  Calendar,
  Settings,
  MoreHorizontal,
  CheckCircle2,
  Grid3X3,
  Lightbulb,
  Vote,
} from 'lucide-react';
import { format } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import { PostCard, PrimerCard, PropositionCard } from '@/components/feed';
import {
  users,
  posts,
  primers,
  propositions,
  type UserProfile,
  type Post,
  type Primer,
  type Proposition,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type TabType = 'posts' | 'primers' | 'propositions';

export default function ProfilePage() {
  const params = useParams();
  const router = useRouter();
  const username = params.username as string;
  const { user: currentUser, isAuthenticated } = useAuthStore();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [content, setContent] = useState<(Post | Primer | Proposition)[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isContentLoading, setIsContentLoading] = useState(true);

  // relationship state (drives the menu labels)
  const [isFollowing, setIsFollowing] = useState(false);
  const [isAssociated, setIsAssociated] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);

  // small menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isOwnProfile = currentUser?.username === username;

  // close menu on outside click / esc
  useEffect(() => {
    if (!menuOpen) return;

    const onDown = (e: MouseEvent) => {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // Load profile
useEffect(() => {
  const loadProfile = async () => {
    try {
      setIsLoading(true);
      const response = await users.getByUsername(username);
      const p = response.data;

      setProfile(p);

      //  REPLACE THE FLAG LOGIC WITH THIS
      const following =
        !!(p as any).isFollowing ||
        !!(p as any).following ||
        !!(p as any).viewerIsFollowing;

      const associated =
        !!(p as any).isAssociated ||
        !!(p as any).isAssociate ||
        !!(p as any).viewerIsAssociate;

      const blocked =
        !!(p as any).isBlocked ||
        !!(p as any).blocked ||
        !!(p as any).viewerIsBlocked;

      setIsFollowing(following);
      setIsAssociated(associated);
      setIsBlocked(blocked);
      //  END REPLACEMENT
    } catch (error) {
      console.error('Failed to load profile:', error);
      router.push('/404');
    } finally {
      setIsLoading(false);
    }
  };

  loadProfile();
}, [username, router]);

    // Load content based on tab
    useEffect(() => {
    if (!profile?.id) return;

    let cancelled = false;

    const loadContent = async () => {
      console.log('[Profile] loadContent', { activeTab, profileId: profile.id });

      setIsContentLoading(true);
      setContent([]);

      try {
        if (activeTab === 'posts') {
          console.log('[Profile] fetching posts', `/posts/user/${profile.id}`);
          const res = await posts.getUserPosts(profile.id, 1, 20);
          if (!cancelled) setContent(res.data ?? []);
          return;
        }

        if (activeTab === 'primers') {
          const res = await primers.getFeed(1, 50);
          const mine = (res.data ?? []).filter(
            (p: Primer) => (p as any)?.author?.id === profile.id
          );
          if (!cancelled) setContent(mine);
          return;
        }

        if (activeTab === 'propositions') {
          const res = await propositions.getFeed(1, 50);
          const mine = (res.data ?? []).filter(
            (p: Proposition) => (p as any)?.author?.id === profile.id
          );
          if (!cancelled) setContent(mine);
          return;
        }
      } catch (err) {
        console.error('[Profile] Failed to load content:', err);
        if (!cancelled) setContent([]);
      } finally {
        if (!cancelled) setIsContentLoading(false);
      }
    };

    loadContent();

    return () => {
      cancelled = true;
    };
  }, [profile?.id, activeTab]);


  const requireAuth = (msg: string) => {
    alert(msg);
    router.push('/auth/login');
  };

  const doAction = async (
    fn: () => Promise<any>,
    optimistic?: () => void
  ) => {
    if (!profile || actionLoading) return;
    setActionLoading(true);
    try {
      optimistic?.();
      await fn();
    } catch (e) {
      console.error('Action failed:', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleFollowToggle = async () => {
    if (!isAuthenticated) return requireAuth('Please login to follow users');
    if (!profile) return;

    await doAction(
      () => (isFollowing ? users.unfollow(profile.id) : users.follow(profile.id)),
      () => {
        setIsFollowing((prev) => {
          const nextFollowing = !prev;

          setProfile((p) => {
            if (!p) return p;
            const current = Number(p.followersCount || 0);
            const nextCount = nextFollowing ? current + 1 : Math.max(0, current - 1);
            return { ...p, followersCount: nextCount };
          });

          return nextFollowing;
        });
      }
    );

    setMenuOpen(false);
  };

    const handleAssociateToggle = async () => {
    if (!isAuthenticated) return requireAuth('Please login to manage associates');
    if (!profile) return;
    if (isBlocked) return;

    await doAction(
      () =>
        isAssociated
          ? users.removeAssociate(profile.id)          // ✅ if already associated → remove
          : users.sendAssociateRequest(profile.id),    // ✅ if not associated → request
      () => {
        setIsAssociated((v) => !v);

        setProfile((p) => {
          if (!p) return p;
          const current = Number((p as any).associatesCount || 0);
          const next = isAssociated ? Math.max(0, current - 1) : current + 1;
          return { ...(p as any), associatesCount: next } as UserProfile;
        });
      }
    );

    setMenuOpen(false);
  };


  const handleBlockToggle = async () => {
    if (!isAuthenticated) return requireAuth('Please login to block users');
    if (!profile) return;

    await doAction(
      () => (isBlocked ? users.unblock(profile.id) : users.block(profile.id)),
      () => {
        setIsBlocked((v) => !v);

        // Optional: if blocking someone, you may want to clear follow/associate locally
        // (backend may also enforce this)
        if (!isBlocked) {
          // we are about to block
          setIsFollowing(false);
          setIsAssociated(false);
        }
      }
    );

    setMenuOpen(false);
  };

  const handleMessage = () => {
    if (!profile) return;
    if (!isAuthenticated) return requireAuth('Please log in to send memos');
    router.push(`/memos?user=${profile.id}`);
  };

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="max-w-3xl mx-auto animate-pulse">
          <div className="h-48 bg-muted rounded-2xl mb-4" />
          <div className="flex items-end gap-4 -mt-16 px-6">
            <div className="w-32 h-32 rounded-full bg-muted border-4 border-card" />
            <div className="flex-1 pb-4">
              <div className="h-6 w-48 bg-muted rounded mb-2" />
              <div className="h-4 w-32 bg-muted rounded" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <p className="text-muted-foreground">User not found</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Profile Header */}
        <Card padding="none" className="overflow-hidden">
          {/* Cover Image */}
          <div
            className="h-64 bg-gradient-to-br from-vote-600 to-vote-800 bg-cover bg-center"
            style={
              (profile as any).coverImage
                ? {
                    backgroundImage: `url(${(profile as any).coverImage})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            }
          />

          {/* Profile Info */}
          <div className="px-6 pb-6">
            <div className="flex items-end gap-5 -mt-20 mb-4">
              <div className="w-40 h-40 border-4 border-card rounded-full overflow-hidden bg-card">
                <Avatar
                  src={profile.avatar}
                  name={profile.displayName}
                  size="xl"
                  className="w-full h-full"
                />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-display font-bold text-foreground">
                      {profile.displayName}
                    </h1>
                    {(profile as any).isVerified && (
                      <CheckCircle2 className="w-5 h-5 text-primary fill-vote-500" />
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isOwnProfile ? (
                      <Link href="/settings">
                        <Button variant="secondary" size="sm">
                          <Settings className="w-4 h-4 mr-2" />
                          Edit Profile
                        </Button>
                      </Link>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleMessage}
                          aria-label="Send memo"
                          className="px-2"
                        >
                          <img src="/nav/messaging_iw.png" alt="" className="w-4 h-4" />
                        </Button>

                        {/* 3-dot menu */}
                        <div className="relative" ref={menuRef}>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setMenuOpen((v) => !v)}
                            disabled={actionLoading}
                            aria-expanded={menuOpen}
                            aria-haspopup="menu"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>

                          {menuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card shadow-lg overflow-hidden z-50"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                disabled={actionLoading || isBlocked}
                                onClick={handleFollowToggle}
                                className={clsx(
                                  'w-full text-left px-4 py-3 text-sm hover:bg-muted transition',
                                  (actionLoading || isBlocked) && 'opacity-50 cursor-not-allowed'
                                )}
                              >
                                {isFollowing ? 'Unfollow' : 'Follow'}
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                disabled={actionLoading || isBlocked}
                                onClick={handleAssociateToggle}
                                className={clsx(
                                  'w-full text-left px-4 py-3 text-sm hover:bg-muted transition',
                                  (actionLoading || isBlocked) && 'opacity-50 cursor-not-allowed'
                                )}
                              >
                                {isAssociated ? 'Disassociate' : 'Associate request'}
                              </button>

                              <div className="h-px bg-border" />

                              <button
                                type="button"
                                role="menuitem"
                                disabled={actionLoading}
                                onClick={handleBlockToggle}
                                className={clsx(
                                  'w-full text-left px-4 py-3 text-sm transition',
                                  isBlocked
                                    ? 'hover:bg-muted'
                                    : 'text-destructive hover:bg-destructive/10',
                                  actionLoading && 'opacity-50 cursor-not-allowed'
                                )}
                              >
                                {isBlocked ? 'Unblock' : 'Block'}
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-muted-foreground mt-1">@{profile.username}</p>
              </div>
            </div>

            {/* Bio */}
            {(profile as any).bio && (
              <p className="text-muted-foreground mb-4">{(profile as any).bio}</p>
            )}

            {/* Meta info */}
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-4">
              {(profile as any).location && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {(profile as any).location}
                </span>
              )}
              {(profile as any).website && (
                <a
                  href={(profile as any).website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-primary hover:underline"
                >
                  <LinkIcon className="w-4 h-4" />
                  {(profile as any).website.replace(/^https?:\/\//, '')}
                </a>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                Joined {profile.createdAt ? format(new Date(profile.createdAt), 'MMMM yyyy') : '—'}
              </span>
            </div>

            {/* Stats */}
            <div className="flex items-center gap-6">
              <Link href={`/profile/${username}/following`} className="hover:underline">
                <span className="font-semibold text-foreground">
                  {(profile as any).followingCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Following</span>
              </Link>
              <Link href={`/profile/${username}/followers`} className="hover:underline">
                <span className="font-semibold text-foreground">
                  {(profile as any).followersCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Followers</span>
              </Link>
              <div>
                <span className="font-semibold text-foreground">
                  {(profile as any).associatesCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Associates</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Content Tabs */}
        <div className="flex gap-1 p-1 bg-card/50 rounded-xl">
          <button
            onClick={() => {
              setActiveTab('posts');
              setContent([]);          // clear immediately
              setIsContentLoading(true);
            }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all',
              activeTab === 'posts'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Grid3X3 className="w-4 h-4" />
            Posts
            <span className="text-xs text-muted-foreground">
              {(profile as any).postsCount ?? 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('primers')}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all',
              activeTab === 'primers'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Lightbulb className="w-4 h-4" />
            Primers
            <span className="text-xs text-muted-foreground">
              {(profile as any).primersCount ?? 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('propositions')}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all',
              activeTab === 'propositions'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Vote className="w-4 h-4" />
            Propositions
            <span className="text-xs text-muted-foreground">
              {(profile as any).propositionsCount ?? 0}
            </span>
          </button>
        </div>

        {/* Content */}
        {isContentLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <div className="h-32 w-full bg-muted rounded-xl" />
              </Card>
            ))}
          </div>
        ) : content.length === 0 ? (
          <Card className="text-center py-12">
            <p className="text-muted-foreground">
              {activeTab === 'posts' && 'No posts yet'}
              {activeTab === 'primers' && 'No primers yet'}
              {activeTab === 'propositions' && 'No propositions yet'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {content.map((item) => (
              <div key={(item as any).id}>
                {activeTab === 'posts' && <PostCard post={item as Post} />}
                {activeTab === 'primers' && <PrimerCard primer={item as Primer} />}
                {activeTab === 'propositions' && (
                  <PropositionCard proposition={item as Proposition} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
