'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import {
  Globe, Lock, Users, ArrowLeft, Settings, UserPlus, UserMinus,
  ChevronRight, Send, Plus, CheckCircle2, Clock, BarChart2, Trash2,
} from 'lucide-react';
import { Card, Button, Avatar, Input } from '@/components/ui';
import {
  communities,
  type Community,
  type CommunityMember,
  type CommunityPost,
  type CommunityDraft,
  type CommunityProposition,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { propositions as propositionApi } from '@/lib/api';

type Tab = 'discussion' | 'votes' | 'members' | 'about';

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
    MODERATOR: 'bg-yellow-500/10 text-yellow-400',
    MEMBER: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colours[role] ?? colours.MEMBER}`}>
      {role}
    </span>
  );
}

// ─── Discussion Tab ───────────────────────────────────────────────────────────
function DiscussionTab({ communityId, isMember }: { communityId: string; isMember: boolean }) {
  const { user } = useAuthStore();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await communities.getPosts(communityId);
      setPosts(res.data);
    } catch { /* silent */ }
    finally { setIsLoading(false); }
  }, [communityId]);

  useEffect(() => { load(); }, [load]);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setPosting(true);
    try {
      const res = await communities.createPost(communityId, { content });
      setPosts((p) => [res.data, ...p]);
      setContent('');
    } catch { /* silent */ }
    finally { setPosting(false); }
  }

  return (
    <div className="space-y-4">
      {isMember && (
        <Card className="p-4">
          <form onSubmit={handlePost} className="flex gap-3 items-start">
            <Avatar src={user?.avatar ?? undefined} name={user?.displayName ?? ''} size="sm" />
            <div className="flex-1">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Start a discussion..."
                rows={2}
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
              <div className="flex justify-end mt-2">
                <Button type="submit" size="sm" isLoading={posting} disabled={!content.trim()}>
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
      ) : posts.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>No posts yet. {isMember ? 'Start the conversation!' : 'Join to participate.'}</p>
        </div>
      ) : (
        posts.map((post) => (
          <Card key={post.id} className="p-4">
            <div className="flex gap-3">
              <Avatar src={post.author.avatar ?? undefined} name={post.author.displayName ?? post.author.username} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-medium text-sm text-foreground">
                    {post.author.displayName ?? post.author.username}
                  </span>
                  <span className="text-xs text-muted-foreground">{timeAgo(post.createdAt)}</span>
                </div>
                <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">{post.content}</p>
                <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                  <span>{post._count.yays} yays</span>
                  <span>{post._count.comments} comments</span>
                </div>
              </div>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

// ─── Vote System Tab ──────────────────────────────────────────────────────────
function VotesTab({ communityId, isMember, role }: { communityId: string; isMember: boolean; role?: string | null }) {
  const { user } = useAuthStore();
  const canModerate = role === 'ADMIN' || role === 'MODERATOR';

  const [draftTab, setDraftTab] = useState<'drafts' | 'propositions'>('drafts');
  const [drafts, setDrafts] = useState<CommunityDraft[]>([]);
  const [props, setProps] = useState<CommunityProposition[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [loadingProps, setLoadingProps] = useState(true);

  // New draft form
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [draftForm, setDraftForm] = useState({ title: '', content: '', options: 'Yes\nNo\nUnsure' });
  const [submitting, setSubmitting] = useState(false);

  // My voted set
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set());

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

  useEffect(() => { loadDrafts(); loadProps(); }, [loadDrafts, loadProps]);

  async function submitDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draftForm.content.trim()) return;
    setSubmitting(true);
    try {
      const options = draftForm.options.split('\n').map((s) => s.trim()).filter(Boolean);
      const res = await communities.createDraft(communityId, {
        title: draftForm.title.trim() || undefined,
        content: draftForm.content.trim(),
        options: options.length >= 2 ? options : undefined,
      });
      setDrafts((d) => [res.data, ...d]);
      setDraftForm({ title: '', content: '', options: 'Yes\nNo\nUnsure' });
      setShowDraftForm(false);
    } catch { /* */ }
    finally { setSubmitting(false); }
  }

  async function promote(draftId: string) {
    try {
      const res = await communities.promoteDraft(communityId, draftId);
      setDrafts((d) => d.filter((dr) => dr.id !== draftId));
      setProps((p) => [res.data, ...p]);
    } catch { /* */ }
  }

  async function castVote(propositionId: string, optionId: string) {
    if (votedIds.has(propositionId)) return;
    try {
      await propositionApi.vote(propositionId, optionId);
      setVotedIds((s) => new Set(s).add(propositionId));
      loadProps();
    } catch { /* */ }
  }

  return (
    <div>
      {/* Sub-tab */}
      <div className="flex gap-1 border-b border-border mb-5">
        {(['drafts', 'propositions'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setDraftTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize ${
              draftTab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t === 'drafts' ? 'Drafts' : 'Active Votes'}
          </button>
        ))}
      </div>

      {draftTab === 'drafts' && (
        <div className="space-y-4">
          {isMember && (
            <div>
              {showDraftForm ? (
                <Card className="p-4">
                  <form onSubmit={submitDraft} className="space-y-3">
                    <Input
                      placeholder="Title (optional)"
                      value={draftForm.title}
                      onChange={(e) => setDraftForm((f) => ({ ...f, title: e.target.value }))}
                    />
                    <textarea
                      required
                      placeholder="Describe the issue or proposal..."
                      rows={3}
                      value={draftForm.content}
                      onChange={(e) => setDraftForm((f) => ({ ...f, content: e.target.value }))}
                      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                    />
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Vote options (one per line)</label>
                      <textarea
                        rows={3}
                        value={draftForm.options}
                        onChange={(e) => setDraftForm((f) => ({ ...f, options: e.target.value }))}
                        className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                      />
                    </div>
                    <div className="flex gap-2 justify-end">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setShowDraftForm(false)}>Cancel</Button>
                      <Button type="submit" size="sm" isLoading={submitting}>Submit Draft</Button>
                    </div>
                  </form>
                </Card>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setShowDraftForm(true)} className="w-full border border-dashed border-border">
                  <Plus className="w-4 h-4 mr-1" /> Propose an issue
                </Button>
              )}
            </div>
          )}

          {loadingDrafts ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-24 bg-muted/40 rounded-xl animate-pulse" />)}</div>
          ) : drafts.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No drafts yet.</p>
          ) : (
            drafts.map((draft) => (
              <Card key={draft.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    {draft.title && <h4 className="font-medium text-foreground text-sm mb-1">{draft.title}</h4>}
                    <p className="text-sm text-muted-foreground line-clamp-2">{draft.content}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                      <span>by {draft.author.displayName ?? draft.author.username}</span>
                      <span>{timeAgo(draft.createdAt)}</span>
                      <span>{draft._count.yays} yays</span>
                    </div>
                  </div>
                  {canModerate && (
                    <Button size="sm" variant="ghost" onClick={() => promote(draft.id)} className="shrink-0 text-primary border border-primary/30 hover:bg-primary/5">
                      <ChevronRight className="w-4 h-4 mr-1" /> Promote
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {draftTab === 'propositions' && (
        <div className="space-y-4">
          {loadingProps ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-32 bg-muted/40 rounded-xl animate-pulse" />)}</div>
          ) : props.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No active votes yet. Promote a draft to start one.</p>
          ) : (
            props.map((prop) => {
              const hasVoted = votedIds.has(prop.id);
              const isActive = prop.status === 'VOTING';
              const totalVotes = prop.options.reduce((s, o) => s + o.voteCount, 0);
              return (
                <Card key={prop.id} className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {isActive
                          ? <Clock className="w-3.5 h-3.5 text-green-400" />
                          : <CheckCircle2 className="w-3.5 h-3.5 text-muted-foreground" />}
                        {prop.propositionCode && (
                          <span className="text-xs text-muted-foreground font-mono">{prop.propositionCode}</span>
                        )}
                      </div>
                      <h4 className="font-medium text-foreground">{prop.title}</h4>
                      <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{prop.content}</p>
                    </div>
                    <BarChart2 className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
                  </div>

                  <div className="space-y-2">
                    {prop.options.map((opt) => {
                      const pct = totalVotes > 0 ? Math.round((opt.voteCount / totalVotes) * 100) : 0;
                      return (
                        <div key={opt.id}>
                          <button
                            disabled={hasVoted || !isActive || !isMember}
                            onClick={() => castVote(prop.id, opt.id)}
                            className="w-full text-left"
                          >
                            <div className="flex items-center justify-between text-sm mb-1">
                              <span className={hasVoted || !isActive ? 'text-foreground' : 'text-foreground hover:text-primary transition-colors'}>{opt.text}</span>
                              {(hasVoted || !isActive) && (
                                <span className="text-xs text-muted-foreground">{pct}% · {opt.voteCount}</span>
                              )}
                            </div>
                            {(hasVoted || !isActive) && (
                              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                                <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
                    <span>{totalVotes} votes</span>
                    {prop.votingEndsAt && isActive && (
                      <span>Ends {new Date(prop.votingEndsAt).toLocaleDateString()}</span>
                    )}
                    {!isMember && isActive && (
                      <span className="text-yellow-400">Join to vote</span>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// ─── Members Tab ──────────────────────────────────────────────────────────────
function MembersTab({ communityId }: { communityId: string }) {
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    communities.getMembers(communityId)
      .then((r) => setMembers(r.data))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [communityId]);

  if (isLoading) return <div className="space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="h-14 bg-muted/40 rounded-xl animate-pulse" />)}</div>;

  return (
    <div className="space-y-2">
      {members.map((m) => (
        <Card key={m.id} className="p-3 flex items-center gap-3">
          <Avatar src={m.user.avatar ?? undefined} name={m.user.displayName ?? m.user.username} size="sm" />
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm text-foreground truncate">{m.user.displayName ?? m.user.username}</p>
            <p className="text-xs text-muted-foreground">@{m.user.username}</p>
          </div>
          <RoleBadge role={m.role} />
        </Card>
      ))}
    </div>
  );
}

// ─── About Tab ────────────────────────────────────────────────────────────────
function AboutTab({ community, onUpdate, canEdit }: { community: Community; onUpdate: (c: Community) => void; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ description: community.description ?? '', rules: community.rules ?? '' });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await communities.update(community.id, {
        description: form.description,
        rules: form.rules,
      });
      onUpdate(res.data);
      setEditing(false);
    } catch { /* */ }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-foreground">About</h3>
          {canEdit && !editing && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              <Settings className="w-4 h-4 mr-1" /> Edit
            </Button>
          )}
        </div>

        {editing ? (
          <div className="space-y-3">
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Description"
              rows={3}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
            <textarea
              value={form.rules}
              onChange={(e) => setForm((f) => ({ ...f, rules: e.target.value }))}
              placeholder="Rules"
              rows={4}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
              <Button size="sm" isLoading={saving} onClick={save}>Save</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
              {community.isPublic ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{community.isPublic ? 'Public community' : 'Private community'}</span>
            </div>
            {community.description ? (
              <p className="text-sm text-foreground whitespace-pre-wrap">{community.description}</p>
            ) : (
              <p className="text-sm text-muted-foreground italic">No description yet.</p>
            )}
          </>
        )}
      </Card>

      {(community.rules || canEdit) && (
        <Card className="p-4">
          <h3 className="font-semibold text-foreground mb-2">Rules</h3>
          {community.rules ? (
            <p className="text-sm text-foreground whitespace-pre-wrap">{community.rules}</p>
          ) : (
            <p className="text-sm text-muted-foreground italic">No rules set.</p>
          )}
        </Card>
      )}

      {!community.isPublic && community.inviteCode && canEdit && (
        <Card className="p-4">
          <h3 className="font-semibold text-foreground mb-2">Invite Code</h3>
          <p className="font-mono text-lg tracking-widest text-primary">{community.inviteCode}</p>
          <p className="text-xs text-muted-foreground mt-1">Share this code so members can join the private community.</p>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="w-4 h-4" />
          <span>{community.memberCount.toLocaleString()} members</span>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Created by {community.creator.displayName ?? community.creator.username} · {new Date(community.createdAt).toLocaleDateString()}
        </p>
      </Card>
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

  const tab = (searchParams.get('tab') as Tab | null) ?? 'discussion';
  const setTab = (t: Tab) => router.replace(`/communities/${id}?tab=${t}`, { scroll: false });

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await communities.getById(id);
      setCommunity(res.data);
    } catch { router.replace('/communities'); }
    finally { setIsLoading(false); }
  }, [id, router]);

  useEffect(() => { load(); }, [load]);

  async function handleJoin() {
    if (!community) return;
    if (!community.isPublic && !community.isMember) {
      setShowInvitePrompt(true);
      return;
    }
    setJoining(true);
    try {
      await communities.join(community.id);
      load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to join');
    } finally { setJoining(false); }
  }

  async function handleJoinPrivate() {
    if (!community) return;
    setJoining(true);
    setError('');
    try {
      await communities.join(community.id, inviteInput.trim().toUpperCase());
      setShowInvitePrompt(false);
      load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Invalid invite code');
    } finally { setJoining(false); }
  }

  async function handleLeave() {
    if (!community) return;
    try {
      await communities.leave(community.id);
      load();
    } catch { /* */ }
  }

  if (isLoading || !community) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-4 animate-pulse">
        <div className="h-48 bg-muted/40 rounded-xl" />
        <div className="h-10 bg-muted/40 rounded-xl w-1/2" />
        <div className="h-64 bg-muted/40 rounded-xl" />
      </div>
    );
  }

  const isMember = community.isMember ?? false;
  const role = community.role;
  const canEdit = role === 'ADMIN';

  const tabs = [
    { id: 'discussion', label: 'Discussion' },
    { id: 'votes', label: 'Vote System' },
    { id: 'members', label: 'Members' },
    { id: 'about', label: 'About' },
  ] as { id: Tab; label: string }[];

  return (
    <div className="max-w-4xl mx-auto">
      {/* Back */}
      <div className="px-4 pt-4">
        <button onClick={() => router.push('/communities')} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="w-4 h-4" /> Communities
        </button>
      </div>

      {/* ── Cover Header (Facebook Group style) ── */}
      <div className="relative">
        <div className="h-52 bg-gradient-to-br from-primary/30 via-primary/10 to-muted overflow-hidden">
          {community.coverImage && (
            <img src={community.coverImage} alt="" className="w-full h-full object-cover" />
          )}
        </div>

        {/* Avatar overlapping cover */}
        <div className="px-4 sm:px-6">
          <div className="flex items-end gap-4 -mt-10 mb-3">
            <Avatar
              src={community.avatar ?? undefined}
              name={community.name}
              size="xl"
              className="ring-4 ring-background shrink-0"
            />
            <div className="flex-1 min-w-0 pb-1">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">{community.name}</h1>
              <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                <span className="flex items-center gap-1">
                  {community.isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {community.isPublic ? 'Public' : 'Private'}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> {community.memberCount.toLocaleString()} members
                </span>
                {role && <RoleBadge role={role} />}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 mb-4 flex-wrap">
            {isAuthenticated && !isMember && (
              <Button size="sm" onClick={handleJoin} isLoading={joining}>
                <UserPlus className="w-4 h-4 mr-1" /> Join Community
              </Button>
            )}
            {isMember && role !== 'ADMIN' && (
              <Button size="sm" variant="ghost" onClick={handleLeave} className="border border-border">
                <UserMinus className="w-4 h-4 mr-1" /> Leave
              </Button>
            )}
          </div>

          {/* Invite code prompt for private communities */}
          {showInvitePrompt && (
            <Card className="p-4 mb-4 max-w-sm">
              <p className="text-sm font-medium text-foreground mb-2">Enter invite code</p>
              <div className="flex gap-2">
                <Input
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="XXXXXXXX"
                  className="font-mono uppercase"
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinPrivate()}
                />
                <Button size="sm" onClick={handleJoinPrivate} isLoading={joining}>Join</Button>
              </div>
              {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
            </Card>
          )}
          {error && !showInvitePrompt && <p className="text-sm text-red-400 mb-3">{error}</p>}
        </div>
      </div>

      {/* ── Tab Navigation ── */}
      <div className="sticky top-0 z-10 bg-background border-b border-border px-4 sm:px-6">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="px-4 sm:px-6 py-5">
        {/* Private community gate */}
        {!community.isPublic && !isMember && tab !== 'about' ? (
          <div className="text-center py-16 text-muted-foreground">
            <Lock className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">This community is private.</p>
            <p className="text-sm mt-1">Join with an invite code to see the content.</p>
            {isAuthenticated && (
              <Button size="sm" className="mt-4" onClick={handleJoin}>Join Community</Button>
            )}
          </div>
        ) : tab === 'discussion' ? (
          <DiscussionTab communityId={community.id} isMember={isMember} />
        ) : tab === 'votes' ? (
          <VotesTab communityId={community.id} isMember={isMember} role={role} />
        ) : tab === 'members' ? (
          <MembersTab communityId={community.id} />
        ) : (
          <AboutTab community={community} onUpdate={setCommunity} canEdit={canEdit} />
        )}
      </div>
    </div>
  );
}
