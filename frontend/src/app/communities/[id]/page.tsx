'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import {
  Globe, Lock, Users, Settings, Send, Plus, ChevronRight,
  CheckCircle2, Clock, BarChart2, ChevronDown, Share2, UserPlus, Camera,
} from 'lucide-react';
import { Card, Button, Avatar, Input } from '@/components/ui';
import { CommunityRightSidebar } from '@/components/layout/CommunityRightSidebar';
import CommunityInviteModal from '@/components/community/CommunityInviteModal';
import ShareDialog from '@/components/share/ShareDialog';
import PostActionsMenu from '@/components/feed/PostActionsMenu';
import { DraftCard } from '@/components/feed/DraftCard';
import { PropositionCard } from '@/components/feed/PropositionCard';
import type { Draft, Proposition } from '@/lib/api';
import { detectMedia, type PastedMedia } from '@/lib/mediaPaste';
import MediaPastePreview from '@/components/media/MediaPastePreview';
import {
  communities,
  type Community,
  type CommunityMember,
  type CommunityPost,
  type CommunityPrimer,
  type CommunityDraft,
  type CommunityProposition,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { PrimerCard } from '@/components/feed/PrimerCard';

type Tab = 'discussion' | 'drafts' | 'primers' | 'propositions' | 'members' | 'about' | 'admin';

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function RoleBadge({ role }: { role: string }) {
  const colours: Record<string, string> = {
    ADMIN: 'bg-primary/10 text-primary',
    SUPERUSER: 'bg-emerald-500/10 text-emerald-500',
    MODERATOR: 'bg-yellow-500/10 text-yellow-400',
    MEMBER: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colours[role] ?? colours.MEMBER}`}>
      {role}
    </span>
  );
}

// ─── About Panel ─────────────────────────────────────────────────────────────
function AboutPanel({
  community, onUpdate, canEdit,
}: {
  community: Community;
  onUpdate: (c: Community) => void;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ description: community.description ?? '', rules: community.rules ?? '' });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await communities.update(community.id, { description: form.description, rules: form.rules });
      onUpdate(res.data);
      setEditing(false);
    } catch { /* */ }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-foreground">About</h3>
          {canEdit && !editing && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              <Settings className="w-3.5 h-3.5 mr-1" /> Edit
            </Button>
          )}
        </div>
        {editing ? (
          <div className="space-y-3">
            <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Description" rows={3}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
            <textarea value={form.rules} onChange={(e) => setForm((f) => ({ ...f, rules: e.target.value }))} placeholder="Rules" rows={3}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
              <Button size="sm" isLoading={saving} onClick={save}>Save</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
              {community.isPublic ? <Globe className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
              <span>{community.isPublic ? 'Public community' : 'Private community'}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
              <Users className="w-4 h-4 shrink-0" />
              <span>{community.memberCount.toLocaleString()} members</span>
            </div>
            {community.description
              ? <p className="text-sm text-foreground whitespace-pre-wrap">{community.description}</p>
              : <p className="text-sm text-muted-foreground italic">No description yet.</p>
            }
            {community.rules && (
              <div className="mt-3 pt-3 border-t border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Rules</p>
                <p className="text-sm text-foreground whitespace-pre-wrap">{community.rules}</p>
              </div>
            )}
            {!community.isPublic && community.inviteCode && canEdit && (
              <div className="mt-3 pt-3 border-t border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Invite Code</p>
                <p className="font-mono text-base tracking-widest text-primary">{community.inviteCode}</p>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

// Adapt CommunityDraft → Draft so DraftCard can render it identically to the home feed
function asDraft(d: CommunityDraft): Draft {
  return {
    id: d.id,
    type: 'draft',
    title: d.title ?? '',
    content: d.content,
    mediaUrls: d.mediaUrls ?? [],
    mediaTypes: d.mediaTypes ?? [],
    category: d.category ?? null,
    tags: d.tags ?? [],
    visibility: 'COMMUNITY' as any,
    isAnonymous: d.isAnonymous ?? false,
    allowTextResponse: d.allowTextResponse,
    yayThreshold: (d as any).yayThreshold ?? 10,
    yayCount: d._count.yays,
    nayCount: d._count.nays,
    commentCount: d._count.comments ?? 0,
    shareCount: 0,
    hasYayed: d.hasYayed ?? false,
    hasNayed: d.hasNayed ?? false,
    hasBookmarked: false,
    author: d.author as any,
    createdAt: d.createdAt,
    status: d.status,
    isArchived: d.isArchived ?? false,
  } as Draft;
}

function asPrimer(p: CommunityPrimer): Draft {
  return {
    id: p.id,
    type: 'primer',
    title: p.title ?? '',
    content: p.content,
    mediaUrls: p.mediaUrls ?? [],
    mediaTypes: p.mediaTypes ?? [],
    category: p.category ?? null,
    tags: p.tags ?? [],
    visibility: 'COMMUNITY' as any,
    isAnonymous: p.isAnonymous ?? false,
    allowTextResponse: p.allowTextResponse,
    yayThreshold: 10,
    yayCount: p._count.yays,
    nayCount: p._count.nays,
    commentCount: p._count.comments ?? 0,
    shareCount: 0,
    hasYayed: p.hasYayed ?? false,
    hasNayed: p.hasNayed ?? false,
    hasBookmarked: false,
    author: p.author as any,
    createdAt: p.createdAt,
    status: p.status,
    isArchived: p.isArchived ?? false,
  } as Draft;
}

function asProposition(p: CommunityProposition): Proposition {
  return {
    id: p.id,
    title: p.title,
    content: p.content,
    category: (p as any).category ?? '',
    propositionCode: p.propositionCode ?? null,
    status: p.status as any,
    votingEndsAt: p.votingEndsAt ?? undefined,
    createdAt: p.createdAt,
    author: p.author as any,
    options: p.options.map(o => ({ id: o.id, text: o.text, order: o.order, voteCount: o.voteCount, percentage: o.percentage })) as any,
    totalVotes: p._count.votes,
    tags: (p as any).tags ?? [],
    mediaUrls: (p as any).mediaUrls ?? [],
    mediaTypes: (p as any).mediaTypes ?? [],
    allowTextResponse: (p as any).allowTextResponse ?? false,
    isAnonymous: (p as any).isAnonymous ?? false,
    hasVoted: p.hasVoted ?? false,
    userVoteOptionId: p.userVoteOptionId,
    userVote: p.userVote ?? null,
    yayCount: 0,
    nayCount: 0,
    commentCount: p._count.comments,
  } as Proposition;
}

// ─── Discussion Tab ───────────────────────────────────────────────────────────
function DiscussionTab({ communityId, isMember, community, onUpdate, canEdit }: {
  communityId: string;
  isMember: boolean;
  community: Community;
  onUpdate: (c: Community) => void;
  canEdit: boolean;
}) {
  const { user } = useAuthStore();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [cPrimers, setCPrimers] = useState<CommunityPrimer[]>([]);
  const [cDrafts, setCDrafts] = useState<CommunityDraft[]>([]);
  const [cProps, setCProps] = useState<CommunityProposition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [pastedMedia, setPastedMedia] = useState<PastedMedia | null>(null);

  // Unified feed sorted by date
  const feedItems = useMemo(() => {
    const items = [
      ...posts.map(p => ({ kind: 'post' as const, data: p, createdAt: p.createdAt })),
      ...cPrimers.map(p => ({ kind: 'primer' as const, data: p, createdAt: p.createdAt })),
      ...cDrafts.map(d => ({ kind: 'draft' as const, data: d, createdAt: d.createdAt })),
      ...cProps.map(p => ({ kind: 'proposition' as const, data: p, createdAt: p.createdAt })),
    ];
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [posts, cPrimers, cDrafts, cProps]);

  const load = useCallback(async () => {
    try {
      const [postsRes, primersRes, draftsRes, propsRes] = await Promise.all([
        communities.getPosts(communityId),
        isMember && community.hasPrimerSuperuser ? communities.getPrimers(communityId) : Promise.resolve({ data: [] }),
        isMember ? communities.getDrafts(communityId) : Promise.resolve({ data: [] }),
        isMember ? communities.getPropositions(communityId) : Promise.resolve({ data: [] }),
      ]);
      setPosts(Array.isArray(postsRes.data) ? postsRes.data : []);
      setCPrimers(Array.isArray((primersRes as any).data) ? (primersRes as any).data : []);
      setCDrafts(Array.isArray((draftsRes as any).data) ? (draftsRes as any).data : []);
      setCProps(Array.isArray((propsRes as any).data) ? (propsRes as any).data : []);
    } catch { /* */ }
    finally { setIsLoading(false); }
  }, [communityId, isMember, community.hasPrimerSuperuser]);

  useEffect(() => { load(); }, [load]);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() && !pastedMedia) return;
    setPosting(true);
    try {
      const res = await communities.createPost(communityId, {
        content,
        ...(pastedMedia ? { mediaUrls: [pastedMedia.url], mediaTypes: [pastedMedia.type === 'image' ? 'image/url' : pastedMedia.type === 'video' ? 'video/url' : 'embed/url'] } : {}),
      });
      setPosts((p) => [res.data, ...p]);
      setContent('');
      setPastedMedia(null);
    } catch { /* */ }
    finally { setPosting(false); }
  }

  return (
    <div className="flex gap-5 items-start">
      {/* Left: feed */}
      <div className="flex-1 min-w-0 space-y-4">
        {isMember && (
          <Card className="p-4">
            <form onSubmit={handlePost} className="flex gap-3 items-start">
              <Avatar src={user?.avatar ?? undefined} name={user?.displayName ?? ''} size="sm" />
              <div className="flex-1">
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text/plain').trim();
                    const media = detectMedia(text);
                    if (media) { e.preventDefault(); setPastedMedia(media); }
                  }}
                  placeholder="Write something..."
                  rows={2}
                  className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                />
                {pastedMedia && (
                  <MediaPastePreview media={pastedMedia} onRemove={() => setPastedMedia(null)} />
                )}
                <div className="flex justify-end mt-2">
                  <Button type="submit" size="sm" isLoading={posting} disabled={!content.trim() && !pastedMedia}>
                    <Send className="w-3.5 h-3.5 mr-1" /> Post
                  </Button>
                </div>
              </div>
            </form>
          </Card>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-muted/40 rounded-xl animate-pulse" />)}
          </div>
        ) : feedItems.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground">
            <p>{isMember ? 'Be the first to start a discussion.' : 'Join to see and post discussions.'}</p>
          </Card>
        ) : (
          feedItems.map((item) => {
            if (item.kind === 'primer') {
              return (
                <PrimerCard
                  key={`primer-${item.data.id}`}
                  primer={asPrimer(item.data) as any}
                  onUpdate={(updated) => setCPrimers(prev =>
                    prev.map(p => p.id === updated.id ? {
                      ...p,
                      _count: { ...p._count, yays: updated.yayCount ?? p._count.yays, nays: updated.nayCount ?? p._count.nays },
                      hasYayed: updated.hasYayed ?? p.hasYayed,
                      hasNayed: updated.hasNayed ?? p.hasNayed,
                    } : p)
                  )}
                />
              );
            }
            if (item.kind === 'draft') {
              return (
                <DraftCard
                  key={`draft-${item.data.id}`}
                  draft={asDraft(item.data)}
                  onUpdate={(updated) => setCDrafts(prev =>
                    prev.map(d => d.id === updated.id ? {
                      ...d,
                      _count: { ...d._count, yays: updated.yayCount ?? d._count.yays, nays: updated.nayCount ?? d._count.nays },
                      hasYayed: updated.hasYayed ?? d.hasYayed,
                      hasNayed: updated.hasNayed ?? d.hasNayed,
                    } : d)
                  )}
                />
              );
            }
            if (item.kind === 'proposition') {
              return (
                <PropositionCard
                  key={`prop-${item.data.id}`}
                  proposition={asProposition(item.data)}
                  onUpdate={(updated) => setCProps(prev =>
                    prev.map(p => p.id === updated.id ? ({
                      ...p,
                      options: (updated.options as any) ?? p.options,
                      _count: { ...p._count, votes: (updated as any).totalVotes ?? p._count.votes },
                      hasVoted: updated.hasVoted ?? p.hasVoted,
                      userVoteOptionId: updated.userVoteOptionId ?? p.userVoteOptionId,
                      userVote: (updated.userVote as any) ?? p.userVote,
                    } as CommunityProposition) : p)
                  )}
                />
              );
            }
            // post
            const post = item.data as CommunityPost;
            return (
              <Card key={`post-${post.id}`} className="p-4">
                <div className="flex gap-3">
                  <Link href={`/profile/${encodeURIComponent(post.author.username)}`} className="shrink-0 hover:opacity-80 transition-opacity">
                    <Avatar src={post.author.avatar ?? undefined} name={post.author.displayName ?? post.author.username} size="sm" />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                        <Link href={`/profile/${encodeURIComponent(post.author.username)}`} className="font-medium text-sm text-foreground hover:underline">{post.author.displayName ?? post.author.username}</Link>
                        <span className="text-xs text-muted-foreground">{timeAgo(post.createdAt)}</span>
                      </div>
                      <PostActionsMenu
                        itemId={post.id}
                        kind="post"
                        contentType="post"
                        isAuthor={user?.id === post.author.id}
                        reportedUserId={post.author.id}
                        onHide={() => setPosts(p => p.filter(x => x.id !== post.id))}
                        onDeleted={() => setPosts(p => p.filter(x => x.id !== post.id))}
                      />
                    </div>
                    <Link href={`/posts/${post.id}`} className="block hover:opacity-90 transition-opacity">
                      {post.content && <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">{post.content}</p>}
                      {post.mediaUrls?.length > 0 && post.mediaUrls.map((url, i) => {
                        const type = post.mediaTypes?.[i] ?? '';
                        const isImg = type.startsWith('image') || /\.(jpe?g|png|gif|webp|svg|bmp|avif)(\?.*)?$/i.test(url);
                        const isVid = type.startsWith('video') || /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
                        const ytMatch = url.match(/(?:youtube\.com\/watch\?.*v=|youtu\.be\/)([^&?/]+)/);
                        return (
                          <div key={i} className="mt-2 rounded-xl overflow-hidden border border-border" onClick={e => e.preventDefault()}>
                            {isImg && <img src={url} alt="" className="w-full max-h-72 object-contain bg-black/10" loading="lazy" />}
                            {isVid && !isImg && <video src={url} controls muted playsInline className="w-full max-h-72" onClick={e => e.stopPropagation()} />}
                            {ytMatch && <div className="relative w-full" style={{paddingBottom:'56.25%'}}><iframe src={`https://www.youtube.com/embed/${ytMatch[1]}`} className="absolute inset-0 w-full h-full" allowFullScreen title="video" /></div>}
                            {!isImg && !isVid && !ytMatch && <a href={url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="block px-3 py-2 text-xs text-primary hover:underline truncate">{url}</a>}
                          </div>
                        );
                      })}
                    </Link>
                    <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                      <span>{post._count.yays} yays</span>
                      <Link href={`/posts/${post.id}`} className="hover:text-foreground">{post._count.comments} comments</Link>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Right: About panel */}
      <div className="w-72 shrink-0 hidden lg:block">
        <AboutPanel community={community} onUpdate={onUpdate} canEdit={canEdit} />
      </div>
    </div>
  );
}

// ─── Vote System Tab ──────────────────────────────────────────────────────────
function VotesTab({ communityId, isMember, canCreatePrimer, mode }: { communityId: string; isMember: boolean; role?: string | null; canCreatePrimer?: boolean; mode: 'drafts' | 'primers' | 'propositions' }) {
  const [primers, setPrimers] = useState<CommunityPrimer[]>([]);
  const [drafts, setDrafts] = useState<CommunityDraft[]>([]);
  const [props, setProps] = useState<CommunityProposition[]>([]);
  const [loadingPrimers, setLoadingPrimers] = useState(true);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [loadingProps, setLoadingProps] = useState(true);

  const loadPrimers = useCallback(async () => {
    try { const r = await communities.getPrimers(communityId); setPrimers(r.data); }
    catch { /* */ }
    finally { setLoadingPrimers(false); }
  }, [communityId]);

  const loadDrafts = useCallback(async () => {
    try { const r = await communities.getDrafts(communityId); setDrafts(r.data); }
    catch { /* */ }
    finally { setLoadingDrafts(false); }
  }, [communityId]);

  const loadProps = useCallback(async () => {
    try { const r = await communities.getPropositions(communityId); setProps(r.data); }
    catch { /* */ }
    finally { setLoadingProps(false); }
  }, [communityId]);

  useEffect(() => { loadPrimers(); loadDrafts(); loadProps(); }, [loadPrimers, loadDrafts, loadProps]);



  return (
    <div>
      {mode === 'primers' && (
        <div className="space-y-4">
          {canCreatePrimer && (
            <Link href={`/create?type=primer&community=${communityId}`}>
              <Button variant="ghost" size="sm" className="w-full border border-dashed border-border">
                <Plus className="w-4 h-4 mr-1" /> Create community primer
              </Button>
            </Link>
          )}
          {loadingPrimers ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-24 bg-muted/40 rounded-xl animate-pulse" />)}</div>
          ) : primers.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No primers yet.</p>
          ) : (
            primers.map((primer) => (
              <PrimerCard
                key={primer.id}
                primer={asPrimer(primer) as any}
                onUpdate={(updated) => setPrimers(prev =>
                  prev.map(p => p.id === updated.id ? {
                    ...p,
                    _count: { ...p._count, yays: updated.yayCount ?? p._count.yays, nays: updated.nayCount ?? p._count.nays },
                    hasYayed: updated.hasYayed ?? p.hasYayed,
                    hasNayed: updated.hasNayed ?? p.hasNayed,
                  } : p)
                )}
              />
            ))
          )}
        </div>
      )}

      {mode === 'drafts' && (
        <div className="space-y-4">
          {isMember && (
            <Link href={`/create?type=draft&community=${communityId}`}>
              <Button variant="ghost" size="sm" className="w-full border border-dashed border-border">
                <Plus className="w-4 h-4 mr-1" /> Propose an issue
              </Button>
            </Link>
          )}
          {loadingDrafts ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-24 bg-muted/40 rounded-xl animate-pulse" />)}</div>
          ) : drafts.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No drafts yet.</p>
          ) : (
            drafts.map((draft) => (
              <div key={draft.id}>
                <DraftCard
                  draft={asDraft(draft)}
                  onUpdate={(updated) => setDrafts(prev =>
                    prev.map(d => d.id === updated.id ? {
                      ...d,
                      _count: { ...d._count, yays: updated.yayCount ?? d._count.yays, nays: updated.nayCount ?? d._count.nays },
                      hasYayed: updated.hasYayed ?? d.hasYayed,
                      hasNayed: updated.hasNayed ?? d.hasNayed,
                    } : d)
                  )}
                />
              </div>
            ))
          )}
        </div>
      )}

      {mode === 'propositions' && (
        <div className="space-y-4">
          {loadingProps ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-32 bg-muted/40 rounded-xl animate-pulse" />)}</div>
          ) : props.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No active votes yet. Promote a draft to start one.</p>
          ) : (
            props.map((prop) => (
              <PropositionCard
                key={prop.id}
                proposition={asProposition(prop)}
                onUpdate={(updated) => setProps(prev =>
                  prev.map(p => p.id === updated.id ? ({
                    ...p,
                    options: ((updated.options as any) ?? p.options) as CommunityProposition['options'],
                    _count: { ...p._count, votes: updated.totalVotes ?? p._count.votes },
                    hasVoted: updated.hasVoted ?? p.hasVoted,
                    userVoteOptionId: updated.userVoteOptionId ?? p.userVoteOptionId,
                    userVote: (updated.userVote as any) ?? p.userVote,
                  } as CommunityProposition) : p)
                )}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Members Tab ──────────────────────────────────────────────────────────────
function MembersTab({ communityId, canAdmin = false, primerSuperuserId, onCommunityUpdate }: { communityId: string; canAdmin?: boolean; primerSuperuserId?: string | null; onCommunityUpdate?: (c: Community) => void }) {
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadMembers = useCallback(() => {
    setIsLoading(true);
    communities.getMembers(communityId).then((r) => setMembers(r.data)).catch(() => {}).finally(() => setIsLoading(false));
  }, [communityId]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  async function setStatus(userId: string, status: string) {
    await communities.updateMemberStatus(communityId, userId, status);
    loadMembers();
  }

  async function setPrimerSuperuser(userId: string | null) {
    const res = await communities.updatePrimerSuperuser(communityId, userId);
    onCommunityUpdate?.(res.data);
    loadMembers();
  }

  if (isLoading) return <div className="space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="h-14 bg-muted/40 rounded-xl animate-pulse" />)}</div>;

  return (
    <div className="space-y-2">
      {members.map((m) => (
        <Card key={m.id} className="p-3 flex items-center gap-3">
          <Avatar src={m.user.avatar ?? undefined} name={m.user.displayName ?? m.user.username} size="sm" />
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm text-foreground truncate">{m.user.displayName ?? m.user.username}</p>
            <p className="text-xs text-muted-foreground">@{m.user.username}{m.status && m.status !== 'APPROVED' ? ` · ${m.status.toLowerCase()}` : ''}</p>
          </div>
          {canAdmin && m.status === 'PENDING' ? (
            <div className="flex gap-2 shrink-0">
              <Button size="sm" onClick={() => setStatus(m.userId, 'APPROVED')}>Approve</Button>
              <Button size="sm" variant="ghost" onClick={() => setStatus(m.userId, 'REJECTED')}>Reject</Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              {canAdmin && m.status === 'APPROVED' && primerSuperuserId !== m.userId && (
                <Button size="sm" variant="ghost" onClick={() => setPrimerSuperuser(m.userId)}>Make Clerk</Button>
              )}
              {canAdmin && m.status === 'APPROVED' && primerSuperuserId === m.userId && (
                <Button size="sm" variant="ghost" onClick={() => setPrimerSuperuser(null)}>Remove Clerk</Button>
              )}
              <RoleBadge role={m.role} />
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

function AdminPanel({ community, onUpdate }: { community: Community; onUpdate: (c: Community) => void }) {
  const [form, setForm] = useState({
    requiresApproval: community.requiresApproval ?? true,
    minAge: community.minAge?.toString() ?? '',
    maxAge: community.maxAge?.toString() ?? '',
    allowedNationalities: (community.allowedNationalities ?? []).join(', '),
    allowedRegions: (community.allowedRegions ?? []).join(', '),
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const parseList = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);
      const res = await communities.update(community.id, {
        requiresApproval: form.requiresApproval,
        minAge: form.minAge ? Number(form.minAge) : null,
        maxAge: form.maxAge ? Number(form.maxAge) : null,
        allowedNationalities: parseList(form.allowedNationalities),
        allowedRegions: parseList(form.allowedRegions),
      });
      onUpdate(res.data);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div>
          <h3 className="font-semibold text-foreground">Membership approval</h3>
          <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(e) => setForm((f) => ({ ...f, requiresApproval: e.target.checked }))}
            />
            Require admin approval for new members
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Input value={form.minAge} onChange={(e) => setForm((f) => ({ ...f, minAge: e.target.value }))} placeholder="Minimum age" type="number" min="0" />
          <Input value={form.maxAge} onChange={(e) => setForm((f) => ({ ...f, maxAge: e.target.value }))} placeholder="Maximum age" type="number" min="0" />
        </div>
        <Input value={form.allowedNationalities} onChange={(e) => setForm((f) => ({ ...f, allowedNationalities: e.target.value }))} placeholder="Allowed nationalities, comma-separated" />
        <Input value={form.allowedRegions} onChange={(e) => setForm((f) => ({ ...f, allowedRegions: e.target.value }))} placeholder="Allowed regions, comma-separated" />
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
          Clerk: {community.primerSuperuser ? (community.primerSuperuser.displayName || `@${community.primerSuperuser.username}`) : 'None assigned'}
        </div>
        <div className="flex justify-end">
          <Button onClick={save} isLoading={saving}>Save settings</Button>
        </div>
      </Card>
      <MembersTab communityId={community.id} canAdmin primerSuperuserId={community.primerSuperuserId} onCommunityUpdate={onUpdate} />
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CommunityPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();

  const [community, setCommunity] = useState<Community | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [showInvitePrompt, setShowInvitePrompt] = useState(false);
  const [error, setError] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const identityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = identityRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsScrolled(!entry.isIntersecting),
      { threshold: 0, rootMargin: '-1px 0px 0px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [community]);

  const tab = (searchParams.get('tab') as Tab | null) ?? 'discussion';
  const setTab = (t: Tab) => router.replace(`/communities/${id}?tab=${t}`, { scroll: false });

  const load = useCallback(async () => {
    if (!id) return;
    try { const res = await communities.getById(id); setCommunity(res.data); }
    catch { router.replace('/communities'); }
    finally { setIsLoading(false); }
  }, [id, router]);

  useEffect(() => { load(); }, [load]);

  async function handleJoin() {
    if (!community) return;
    if (!community.isPublic && !community.isMember) { setShowInvitePrompt(true); return; }
    const previous = community;
    setJoining(true);
    setError('');
    try {
      const res = await communities.join(community.id);
      if (res.data?.status === 'PENDING') {
        setCommunity({ ...community, membershipStatus: 'PENDING' });
        setError('Your membership request is pending admin approval.');
      } else {
        setCommunity({
          ...community,
          isMember: true,
          role: community.role ?? 'MEMBER',
          memberCount: community.isMember ? community.memberCount : community.memberCount + 1,
        });
      }
      load();
    }
    catch (e: unknown) {
      setCommunity(previous);
      setError(e instanceof Error ? e.message : 'Failed to join');
    }
    finally { setJoining(false); }
  }

  async function handleJoinPrivate() {
    if (!community) return;
    const previous = community;
    setJoining(true); setError('');
    try {
      const res = await communities.join(community.id, inviteInput.trim().toUpperCase());
      setShowInvitePrompt(false);
      if (res.data?.status === 'PENDING') {
        setCommunity({ ...community, membershipStatus: 'PENDING' });
        setError('Your membership request is pending admin approval.');
      } else {
        setCommunity({
          ...community,
          isMember: true,
          role: community.role ?? 'MEMBER',
          memberCount: community.isMember ? community.memberCount : community.memberCount + 1,
        });
      }
      load();
    }
    catch (e: unknown) {
      setCommunity(previous);
      setError(e instanceof Error ? e.message : 'Invalid invite code');
    }
    finally { setJoining(false); }
  }

  async function handleLeave() {
    if (!community) return;
    const previous = community;
    setJoining(true);
    setCommunity({
      ...community,
      isMember: false,
      role: null,
      memberCount: Math.max(0, community.memberCount - 1),
    });
    try { await communities.leave(community.id); load(); }
    catch {
      setCommunity(previous);
    } finally {
      setJoining(false);
    }
  }

  if (isLoading || !community) {
    return (
      <div className="animate-pulse">
        <div className="h-[300px] bg-muted/40 w-full" />
        <div className="max-w-5xl mx-auto px-5 py-4 space-y-3">
          <div className="h-8 bg-muted/40 rounded w-1/3" />
          <div className="h-4 bg-muted/40 rounded w-1/4" />
          <div className="h-10 bg-muted/40 rounded w-1/2" />
        </div>
      </div>
    );
  }

  const isMember = community.isMember ?? false;
  const role = community.role;
  const canEdit = role === 'ADMIN';
  const canCreatePrimer = community.primerSuperuserId === user?.id;

  const tabs = [
    { id: 'discussion' as Tab, label: 'Discussion' },
    { id: 'drafts'     as Tab, label: 'Drafts' },
    ...(community.hasPrimerSuperuser ? [{ id: 'primers' as Tab, label: 'Primers' }] : []),
    { id: 'propositions' as Tab, label: 'Propositions' },
    { id: 'members'    as Tab, label: 'Members' },
    { id: 'about'      as Tab, label: 'About' },
    ...(canEdit ? [{ id: 'admin' as Tab, label: 'Admin' }] : []),
  ];

  // First 10 member avatars from the community object
  const memberPreviews = (community as any).members ?? [];

  const memberIds = memberPreviews.map((m: any) => m.user?.id ?? m.userId ?? '').filter(Boolean);

  return (
    <div className="flex h-full min-h-0">
    {/* ── Main content column ── */}
    <div className="flex-1 min-w-0 flex flex-col overflow-y-auto">

      {/* ── Full-width cover (25% taller: 240px → 300px) ── */}
      <div className="h-[300px] w-full bg-muted relative shrink-0 group">
        {community.coverImage
          ? <img src={community.coverImage} alt="" className="absolute inset-0 w-full h-full object-cover" />
          : <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-accent/10" />
        }
        {canEdit && (
          <label className={`absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/60 hover:bg-black/75 text-white text-xs font-medium cursor-pointer transition-opacity ${coverUploading ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
            <Camera className={`w-3.5 h-3.5 ${coverUploading ? 'animate-spin' : ''}`} />
            {coverUploading ? 'Uploading…' : community.coverImage ? 'Change banner' : 'Add banner'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={coverUploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setCoverUploading(true);
                setCoverError('');
                try {
                  const res = await communities.uploadCover(community.id, file);
                  setCommunity(res.data);
                } catch (err: any) {
                  setCoverError(err?.message ?? 'Upload failed');
                } finally {
                  setCoverUploading(false);
                  e.target.value = '';
                }
              }}
            />
          </label>
        )}
        {coverError && (
          <div className="absolute bottom-3 left-3 bg-destructive/90 text-destructive-foreground text-xs px-3 py-1.5 rounded-lg">
            {coverError}
          </div>
        )}
      </div>

      {/* ── Sticky compact bar (visible when scrolled past identity) ── */}
      {isScrolled && (
        <div className="sticky top-0 z-20 bg-card border-b border-border px-4 py-2 flex items-center gap-3 min-w-0">
          {/* Tabs on the left */}
          <div className="flex gap-0 shrink-0">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="w-px h-5 bg-border shrink-0" />
          {/* Community name */}
          <h2 className="font-bold text-sm text-foreground truncate min-w-0">{community.name}</h2>
          {/* Meta */}
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
            {community.isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            <span>{community.memberCount.toLocaleString()}</span>
          </div>
          {/* Mini avatars */}
          {memberPreviews.length > 0 && (
            <div className="hidden sm:flex -space-x-1.5 shrink-0">
              {memberPreviews.slice(0, 5).map((m: any) => (
                <Avatar key={m.id} src={m.user?.avatar ?? undefined} name={m.user?.displayName ?? m.user?.username ?? ''} size="sm" className="ring-1 ring-background w-5 h-5" />
              ))}
            </div>
          )}
          {/* Action buttons */}
          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            {isAuthenticated && !isMember && (
              <Button size="sm" onClick={handleJoin} isLoading={joining} className="text-xs h-7 px-3">Join</Button>
            )}
            <Button variant="outline" size="sm" className="text-xs h-7 px-3" onClick={() => setShowShareDialog(true)}>
              <Share2 className="w-3 h-3 mr-1" /> Share
            </Button>
          </div>
        </div>
      )}

      {/* ── Community identity (full, visible before scroll) ── */}
      <div ref={identityRef} className="border-b border-border px-5 pt-4 pb-0">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-2xl font-bold text-foreground leading-tight">{community.name}</h1>

          <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
            {community.isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{community.isPublic ? 'Public group' : 'Private group'}</span>
            <span>·</span>
            <span>{community.memberCount.toLocaleString()} members</span>
          </div>

          {/* Overlapping member avatars */}
          {memberPreviews.length > 0 && (
            <div className="flex items-center gap-2 mt-2">
              <div className="flex -space-x-2">
                {memberPreviews.slice(0, 10).map((m: any) => (
                  <Avatar key={m.id} src={m.user?.avatar ?? undefined} name={m.user?.displayName ?? m.user?.username ?? ''} size="sm" className="ring-2 ring-background w-7 h-7" />
                ))}
                {community.memberCount > 10 && (
                  <div className="w-7 h-7 rounded-full bg-muted ring-2 ring-background flex items-center justify-center text-[10px] font-semibold text-muted-foreground shrink-0">
                    +{(community.memberCount - 10).toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-2 mt-3 flex-wrap pb-3">
            {isAuthenticated && isMember && (
              <Button size="sm" onClick={() => setShowInviteModal(true)}>
                <UserPlus className="w-4 h-4 mr-1.5" /> Invite
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setShowShareDialog(true)}>
              <Share2 className="w-4 h-4 mr-1.5" /> Share
            </Button>
            {isAuthenticated && !isMember && (
              <Button size="sm" onClick={handleJoin} isLoading={joining}>
                Join group
              </Button>
            )}
            {isAuthenticated && isMember && role !== 'ADMIN' && (
              <Button variant="ghost" size="sm" onClick={handleLeave} isLoading={joining} className="text-destructive hover:text-destructive hover:bg-destructive/10">
                Leave group
              </Button>
            )}
          </div>

          {showInvitePrompt && (
            <div className="pb-3">
              <div className="flex gap-2 max-w-xs">
                <Input value={inviteInput} onChange={(e) => setInviteInput(e.target.value)} placeholder="Invite code" className="font-mono uppercase" onKeyDown={(e) => e.key === 'Enter' && handleJoinPrivate()} />
                <Button size="sm" onClick={handleJoinPrivate} isLoading={joining}>Join</Button>
              </div>
              {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
            </div>
          )}
          {error && !showInvitePrompt && <p className="text-sm text-red-400 pb-3">{error}</p>}
        </div>

        {/* Tab bar (full) */}
        <div className="max-w-5xl mx-auto flex gap-0 -mb-px">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-5 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ── */}
      <div className="flex-1">
        {/* Private gate */}
        {!community.isPublic && !isMember && tab !== 'about' ? (
          <div className="max-w-5xl mx-auto px-5 py-16 text-center text-muted-foreground">
            <Lock className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">This community is private.</p>
            <p className="text-sm mt-1">Join with an invite code to see the content.</p>
            {isAuthenticated && (
              <Button size="sm" className="mt-4" onClick={handleJoin}>Join Community</Button>
            )}
          </div>
        ) : (
          <div className="max-w-5xl mx-auto px-5 py-5">
            {tab === 'discussion' && (
              <DiscussionTab communityId={community.id} isMember={isMember} community={community} onUpdate={setCommunity} canEdit={canEdit} />
            )}
            {(tab === 'drafts' || (tab === 'primers' && community.hasPrimerSuperuser) || tab === 'propositions') && (
              <VotesTab communityId={community.id} isMember={isMember} role={role} canCreatePrimer={canCreatePrimer} mode={tab} />
            )}
            {tab === 'members' && (
              <MembersTab communityId={community.id} canAdmin={canEdit} primerSuperuserId={community.primerSuperuserId} onCommunityUpdate={setCommunity} />
            )}
            {tab === 'about' && (
              <div className="max-w-2xl">
                <AboutPanel community={community} onUpdate={setCommunity} canEdit={canEdit} />
              </div>
            )}
            {tab === 'admin' && canEdit && (
              <div className="max-w-2xl">
                <AdminPanel community={community} onUpdate={setCommunity} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>{/* end main column */}

    {/* ── Right sidebar ── */}
    <CommunityRightSidebar communityId={community.id} memberIds={memberIds} />

    {/* ── Modals ── */}
    <CommunityInviteModal
      communityId={community.id}
      communityName={community.name}
      open={showInviteModal}
      onClose={() => setShowInviteModal(false)}
    />
    <ShareDialog
      open={showShareDialog}
      onClose={() => setShowShareDialog(false)}
      itemTitle={community.name}
      itemUrl={typeof window !== 'undefined' ? window.location.href : `https://home.iswi.co.za/communities/${community.id}`}
      enableExternal
      enableMemo
    />

    </div>
  );
}
