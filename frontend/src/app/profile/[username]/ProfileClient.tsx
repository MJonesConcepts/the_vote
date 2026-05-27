'use client';

/* eslint-disable @next/next/no-img-element */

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { DraftCard, PostCard, PrimerCard, PropositionCard } from '@/components/feed';
import {
  users,
  reports,
  posts,
  primers,
  drafts,
  propositions,
  ApiError,
  type UserProfile,
  type User,
  type Post,
  type Primer,
  type Proposition,
  type Draft,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type TabType = 'posts' | 'drafts' | 'propositions';
type DraftsItem = { kind: 'draft' | 'primer'; data: Draft | Primer };
type ProfileContentItem = Post | Proposition | DraftsItem;

export default function ProfilePage() {
  const params = useParams();
  const router = useRouter();
  const username = params.username as string;
  const { user: currentUser, isAuthenticated, isLoading: isAuthLoading } = useAuthStore();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [content, setContent] = useState<ProfileContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isContentLoading, setIsContentLoading] = useState(true);

  const [isFollowing, setIsFollowing] = useState(false);
  const [isAssociated, setIsAssociated] = useState(false);
  const [isAssociatePending, setIsAssociatePending] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<
    | 'SPAM'
    | 'HARASSMENT'
    | 'HATE_SPEECH'
    | 'VIOLENCE'
    | 'NUDITY'
    | 'FALSE_INFORMATION'
    | 'IMPERSONATION'
    | 'COPYRIGHT'
    | 'OTHER'
  >('SPAM');
  const [reportDescription, setReportDescription] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const contentRequestRef = useRef(0);

  const isOwnProfile = currentUser?.username === username;
  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followTab, setFollowTab] = useState<'followers' | 'following'>('followers');
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [followLoading, setFollowLoading] = useState(false);
  const [followError, setFollowError] = useState('');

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

  useEffect(() => {
    const loadProfile = async () => {
      try {
        setIsLoading(true);
        const response = await users.getByUsername(username);
        const p = response.data;

        setProfile(p);

        const followingRaw =
          (p as any).isFollowing ??
          (p as any).following ??
          (p as any).viewerIsFollowing;

        const associatedRaw =
          (p as any).isAssociated ??
          (p as any).isAssociate ??
          (p as any).viewerIsAssociate;

        const associatePendingRaw =
          (p as any).isAssociatePending ??
          (p as any).associatePending ??
          (p as any).viewerIsAssociatePending;

        const blockedRaw =
          (p as any).isBlocked ??
          (p as any).blocked ??
          (p as any).viewerIsBlocked;

        if (typeof followingRaw === 'boolean') {
          setIsFollowing(followingRaw);
        } else if (currentUser?.id && p?.id) {
          const key = `follow:${currentUser.id}:${p.id}`;
          const cached = localStorage.getItem(key);
          if (cached === 'true' || cached === 'false') {
            setIsFollowing(cached === 'true');
          }
        }

        setIsAssociated(Boolean(associatedRaw));
        setIsAssociatePending(Boolean(associatePendingRaw));
        setIsBlocked(Boolean(blockedRaw));
      } catch (error) {
        console.error('Failed to load profile:', error);
        router.push('/404');
      } finally {
        setIsLoading(false);
      }
    };

    loadProfile();
}, [username, router, currentUser?.id]);

  useEffect(() => {
    if (!profile?.id) return;
    if (isOwnProfile && isAuthLoading) return;

    let cancelled = false;
    const requestId = ++contentRequestRef.current;

    const loadContent = async () => {
      setIsContentLoading(true);
      setContent([]);

      try {
          if (activeTab === 'posts') {
            const res = await posts.getUserPosts(profile.id, 1, 20);
            if (!cancelled && contentRequestRef.current === requestId) {
              setContent(res.data ?? []);
            }
            return;
          }

        if (activeTab === 'drafts') {
          const fetchDrafts = async () => {
            try {
              const res = await drafts.getByUser(profile.id, 1, 50);
              return { items: res.data ?? [], scoped: true };
            } catch (err) {
              if (err instanceof ApiError && err.status === 404) {
                const res = await drafts.getFeed(1, 50);
                return { items: res.data ?? [], scoped: false };
              }
              throw err;
            }
          };

          const fetchPrimers = async () => {
            try {
              const res = await primers.getByUser(profile.id, 1, 50);
              return { items: res.data ?? [], scoped: true };
            } catch (err) {
              if (err instanceof ApiError && err.status === 404) {
                const res = await primers.getFeed(1, 50);
                return { items: res.data ?? [], scoped: false };
              }
              throw err;
            }
          };

          const [draftRes, primerRes] = await Promise.all([fetchDrafts(), fetchPrimers()]);

          const normalize = <T extends { author?: { id?: string } }>(
            items: T[],
            scoped: boolean
          ) =>
            scoped ? items : items.filter((i) => i?.author?.id === profile.id);

          const merged: DraftsItem[] = [
            ...normalize(draftRes.items, draftRes.scoped).map((d) => ({
              kind: 'draft' as const,
              data: d,
            })),
            ...normalize(primerRes.items, primerRes.scoped).map((p) => ({
              kind: 'primer' as const,
              data: p,
            })),
          ]
            .filter((item) => item?.data?.id)
            .sort((a, b) => {
              const aTime = new Date(a.data.createdAt).getTime();
              const bTime = new Date(b.data.createdAt).getTime();
              return bTime - aTime;
            });

          if (!cancelled && contentRequestRef.current === requestId) setContent(merged);
          return;
        }

        if (activeTab === 'propositions') {
          try {
            const res = await propositions.getByUser(profile.id, 1, 50);
            if (!cancelled && contentRequestRef.current === requestId) {
              setContent(res.data ?? []);
            }
          } catch (err) {
            if (err instanceof ApiError && err.status === 404) {
              const res = await propositions.getFeed(1, 50);
              const mine = (res.data ?? []).filter(
                (p: Proposition) => (p as any)?.author?.id === profile.id
              );
              if (!cancelled && contentRequestRef.current === requestId) {
                setContent(mine);
              }
            } else {
              throw err;
            }
          }
          return;
        }
      } catch (err) {
        console.error('[Profile] Failed to load content:', err);
        if (!cancelled && contentRequestRef.current === requestId) setContent([]);
      } finally {
        if (!cancelled && contentRequestRef.current === requestId) setIsContentLoading(false);
      }
    };

    loadContent();

    return () => {
      cancelled = true;
    };
  }, [profile?.id, activeTab, isAuthenticated, isOwnProfile, currentUser?.id, isAuthLoading]);

  const requireAuth = (msg: string) => {
    alert(msg);
    router.push('/auth/login');
  };

  const doAction = async (
    fn: () => Promise<any>,
    optimistic?: () => void,
    onError?: (err: unknown) => void
  ) => {
    if (!profile || actionLoading) return;
    setActionLoading(true);
    try {
      optimistic?.();
      await fn();
    } catch (e) {
      onError?.(e);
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

          if (currentUser?.id && profile?.id) {
            const key = `follow:${currentUser.id}:${profile.id}`;
            localStorage.setItem(key, String(nextFollowing));
          }

          return nextFollowing;
        });
      },
      (err) => {
        const message =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          (err as Error)?.message ||
          '';
        if (typeof message === 'string' && message.toLowerCase().includes('duplicate')) {
          setIsFollowing(true);
          if (currentUser?.id && profile?.id) {
            const key = `follow:${currentUser.id}:${profile.id}`;
            localStorage.setItem(key, 'true');
          }
        }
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
          ? users.removeAssociate(profile.id)
          : users.sendAssociateRequest(profile.id),
      () => {
        if (isAssociated) {
          setIsAssociated(false);
          setIsAssociatePending(false);
        } else {
          setIsAssociated(false);
          setIsAssociatePending(true);
        }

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

          if (!isBlocked) {
            setIsFollowing(false);
            setIsAssociated(false);
            setIsAssociatePending(false);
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

  const openFollowModal = (tab: 'followers' | 'following') => {
    setFollowTab(tab);
    setFollowModalOpen(true);
  };

  const updateProfileContent = (updated: Post | Primer | Draft | Proposition) => {
    setContent((prev) =>
      prev.map((item) => {
        if (activeTab === 'drafts') {
          const draftItem = item as DraftsItem;
          if (draftItem?.data?.id !== updated.id) return item;
          return { ...draftItem, data: updated as Draft | Primer };
        }

        return (item as Post | Proposition).id === updated.id ? (updated as ProfileContentItem) : item;
      })
    );
  };

  const renderUserRow = (u: User) => (
    <Link
      key={u.id}
      href={`/profile/${encodeURIComponent(u.username)}`}
      className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/60 transition-colors"
      onClick={() => setFollowModalOpen(false)}
    >
      <img
        src={u.avatar?.trim() ? u.avatar : '/users/anonymous_orange.png'}
        alt={u.displayName}
        className="w-10 h-10 rounded-full object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground truncate">{u.displayName}</p>
        <p className="text-xs text-foreground/60 truncate">@{u.username}</p>
      </div>
    </Link>
  );

  useEffect(() => {
    if (!followModalOpen || !profile?.id) return;

    const load = async () => {
      setFollowLoading(true);
      setFollowError('');
      try {
        if (followTab === 'followers') {
          const res = await users.getFollowers(profile.id, 1, 100);
          setFollowers(res.data ?? []);
        } else {
          const res = await users.getFollowing(profile.id, 1, 100);
          setFollowing(res.data ?? []);
        }
      } catch (e) {
        setFollowError(e instanceof Error ? e.message : 'Failed to load connections');
      } finally {
        setFollowLoading(false);
      }
    };

    load();
  }, [followModalOpen, followTab, profile?.id]);

  const handleSubmitReport = async () => {
    if (!profile) return;
    if (!isAuthenticated) return requireAuth('Please log in to report users');
    if (reportSubmitting) return;
    setReportSubmitting(true);
    setReportError(null);
    try {
      await reports.create({
        contentType: 'user',
        reportedUserId: profile.id,
        reason: reportReason,
        description: reportDescription.trim() || undefined,
      });
      setReportOpen(false);
      setReportDescription('');
    } catch (err) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err as Error)?.message ||
        'Failed to submit report';
      setReportError(message);
    } finally {
      setReportSubmitting(false);
    }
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
        <Card padding="none" className="overflow-hidden">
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

          <div className="px-6 pb-6">
            <div className="flex items-end gap-5 -mt-20 mb-4">
              <div className="w-40 h-40 border-4 border-card rounded-full overflow-hidden bg-card">
                <Avatar
                  userId={(profile as any).id ?? null}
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
                          variant={isFollowing ? 'secondary' : 'primary'}
                          size="sm"
                          onClick={handleFollowToggle}
                          disabled={actionLoading || isBlocked}
                        >
                          {isFollowing ? 'Unfollow' : 'Follow'}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleMessage}
                          aria-label="Send memo"
                          className="px-2"
                        >
                          <img src="/nav/messaging_iw.png" alt="" className="w-4 h-4" />
                        </Button>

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
                                disabled={actionLoading || isBlocked || isAssociatePending}
                                onClick={handleAssociateToggle}
                                className={clsx(
                                  'w-full text-left px-4 py-3 text-sm hover:bg-muted transition',
                                  (actionLoading || isBlocked || isAssociatePending) &&
                                    'opacity-50 cursor-not-allowed'
                                )}
                              >
                                {isAssociatePending
                                  ? 'Request sent'
                                  : isAssociated
                                    ? 'Disassociate'
                                    : 'Associate request'}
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

                              <div className="h-px bg-border" />

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setReportOpen(true);
                                  setMenuOpen(false);
                                }}
                                className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition"
                              >
                                Report user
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

            {(profile as any).bio && (
              <p className="text-muted-foreground mb-4">{(profile as any).bio}</p>
            )}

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

            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => openFollowModal('following')}
                className="hover:underline"
              >
                <span className="font-semibold text-foreground">
                  {(profile as any).followingCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Following</span>
              </button>
              <button
                type="button"
                onClick={() => openFollowModal('followers')}
                className="hover:underline"
              >
                <span className="font-semibold text-foreground">
                  {(profile as any).followersCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Followers</span>
              </button>
              <div>
                <span className="font-semibold text-foreground">
                  {(profile as any).associatesCount ?? 0}
                </span>
                <span className="text-muted-foreground ml-1">Associates</span>
              </div>
            </div>
          </div>
        </Card>

        <div className="flex gap-1 p-1 bg-card/50 rounded-xl">
          <button
            onClick={() => {
              setActiveTab('posts');
              setContent([]);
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
            onClick={() => {
              setActiveTab('drafts');
              setContent([]);
              setIsContentLoading(true);
            }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all',
              activeTab === 'drafts'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Lightbulb className="w-4 h-4" />
            Drafts
            <span className="text-xs text-muted-foreground">
              {Number((profile as any).draftsCount ?? 0) + Number((profile as any).primersCount ?? 0)}
            </span>
          </button>
          <button
            onClick={() => {
              setActiveTab('propositions');
              setContent([]);
              setIsContentLoading(true);
            }}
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
              {activeTab === 'drafts' && 'No drafts or primers yet'}
              {activeTab === 'propositions' && 'No propositions yet'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {content.map((item) => {
              if (activeTab === 'drafts') {
                const draftItem = item as DraftsItem;
                if (!draftItem?.data?.id) return null;
                return (
                  <div key={draftItem.data.id}>
                    {draftItem.kind === 'draft' ? (
                      <DraftCard draft={draftItem.data as Draft} onUpdate={updateProfileContent} />
                    ) : (
                      <PrimerCard primer={draftItem.data as Primer} onUpdate={updateProfileContent} />
                    )}
                  </div>
                );
              }

              return (
                <div key={(item as Post | Proposition).id}>
                  {activeTab === 'posts' && <PostCard post={item as Post} onUpdate={updateProfileContent} />}
                  {activeTab === 'propositions' && (
                    <PropositionCard proposition={item as Proposition} onUpdate={updateProfileContent} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={followModalOpen} onOpenChange={setFollowModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Connections</DialogTitle>
            <DialogDescription>
              {profile.displayName}&apos;s followers and following
            </DialogDescription>
          </DialogHeader>

          <Tabs value={followTab} onValueChange={(v) => setFollowTab(v as 'followers' | 'following')}>
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="followers">Followers</TabsTrigger>
              <TabsTrigger value="following">Following</TabsTrigger>
            </TabsList>

            <div className="pt-3">
              {followError && (
                <div className="mb-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">
                  {followError}
                </div>
              )}

              {followLoading && (
                <div className="text-sm text-muted-foreground">Loading...</div>
              )}
            </div>

            <TabsContent value="followers" className="mt-0">
              {!followLoading && followers.length === 0 ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  No followers yet.
                </div>
              ) : (
                <div className="max-h-[50vh] overflow-y-auto space-y-1">
                  {followers.map(renderUserRow)}
                </div>
              )}
            </TabsContent>

            <TabsContent value="following" className="mt-0">
              {!followLoading && following.length === 0 ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  Not following anyone yet.
                </div>
              ) : (
                <div className="max-h-[50vh] overflow-y-auto space-y-1">
                  {following.map(renderUserRow)}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <div className="pt-3">
            <Button variant="secondary" className="w-full" onClick={() => setFollowModalOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report user</DialogTitle>
            <DialogDescription>
              Help us keep Iswi safe. Choose a reason and add details if needed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Reason</label>
              <select
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                value={reportReason}
                onChange={(e) =>
                  setReportReason(e.target.value as typeof reportReason)
                }
              >
                <option value="SPAM">Spam</option>
                <option value="HARASSMENT">Harassment</option>
                <option value="HATE_SPEECH">Hate speech</option>
                <option value="VIOLENCE">Violence</option>
                <option value="NUDITY">Nudity</option>
                <option value="FALSE_INFORMATION">False information</option>
                <option value="IMPERSONATION">Impersonation</option>
                <option value="COPYRIGHT">Copyright</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Details (optional)</label>
              <Textarea
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Add any details that help us review the report"
              />
            </div>

            {reportError && (
              <p className="text-sm text-destructive">{reportError}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setReportOpen(false)}
              disabled={reportSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleSubmitReport} disabled={reportSubmitting}>
              {reportSubmitting ? 'Sending...' : 'Submit report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
