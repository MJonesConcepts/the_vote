'use client';

import { useEffect, useState } from 'react';
import { X, UserPlus, Search } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { users, communities } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { showToast } from '@/lib/toast';

interface Props {
  communityId: string;
  communityName: string;
  open: boolean;
  onClose: () => void;
}

export default function CommunityInviteModal({ communityId, communityName, open, onClose }: Props) {
  const { user } = useAuthStore();
  const [associates, setAssociates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open || !user?.id) return;
    setLoading(true);
    setSelected(new Set());
    setSearch('');
    users.getAssociates(user.id, 1, 200)
      .then(res => setAssociates(Array.isArray(res.data) ? res.data : []))
      .catch(() => setAssociates([]))
      .finally(() => setLoading(false));
  }, [open, user?.id]);

  const filtered = associates.filter(a => {
    const q = search.toLowerCase();
    return !q
      || (a.displayName || '').toLowerCase().includes(q)
      || (a.username || '').toLowerCase().includes(q);
  });

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleSend = async () => {
    if (selected.size === 0) return;
    setSending(true);
    try {
      const res = await communities.inviteUsers(communityId, Array.from(selected));
      showToast(`${res.data.invited} invite${res.data.invited !== 1 ? 's' : ''} sent`);
      onClose();
    } catch {
      showToast('Failed to send invites');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-xl flex flex-col max-h-[80vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h2 className="font-semibold text-foreground">Invite to {communityName}</h2>
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2 bg-muted rounded-lg px-3 h-9">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search associates…"
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
          </div>
        </div>

        {/* Associate list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-8">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              {associates.length === 0 ? 'No associates yet.' : 'No matches.'}
            </p>
          ) : filtered.map(a => {
            const id = String(a.id ?? a._id ?? '');
            const name = a.displayName || a.username || 'Unknown';
            const isSelected = selected.has(id);
            return (
              <button
                key={id}
                onClick={() => toggle(id)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/40 transition-colors text-left"
              >
                <div className={`w-5 h-5 rounded border-2 shrink-0 flex items-center justify-center transition-colors ${isSelected ? 'bg-primary border-primary' : 'border-border'}`}>
                  {isSelected && <span className="text-primary-foreground text-xs font-bold">✓</span>}
                </div>
                <Avatar userId={id} src={a.avatar} name={name} size="sm" className="w-8 h-8 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{name}</p>
                  <p className="text-xs text-muted-foreground">@{a.username}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-border shrink-0 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {selected.size > 0 ? `${selected.size} selected` : 'Select associates to invite'}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
            <Button
              size="sm"
              disabled={selected.size === 0 || sending}
              isLoading={sending}
              onClick={handleSend}
            >
              <UserPlus className="w-3.5 h-3.5 mr-1.5" />
              Send {selected.size > 0 ? `(${selected.size})` : ''}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
