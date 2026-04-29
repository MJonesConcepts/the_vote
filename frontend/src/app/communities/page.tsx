'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, Plus, Globe, Lock } from 'lucide-react';
import { Card, Button, Avatar } from '@/components/ui';
import { communities, type Community } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function CommunitiesPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();

  const [discover, setDiscover] = useState<Community[]>([]);
  const [mine, setMine] = useState<Community[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'discover' | 'mine'>('discover');

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const [discoverRes, mineRes] = await Promise.all([
          communities.list(1, 20),
          isAuthenticated ? communities.getMine() : Promise.resolve(null),
        ]);
        setDiscover(discoverRes.data);
        if (mineRes) setMine(mineRes.data);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [isAuthenticated]);

  const tabs = [
    { id: 'discover', label: 'Discover' },
    ...(isAuthenticated ? [{ id: 'mine', label: 'My Communities' }] : []),
  ] as { id: 'discover' | 'mine'; label: string }[];

  const items = activeTab === 'mine' ? mine : discover;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Communities</h1>
          <p className="text-sm text-muted-foreground mt-1">Organise, discuss, and vote on issues that matter</p>
        </div>
        {isAuthenticated && (
          <Button onClick={() => router.push('/communities/new')} size="sm">
            <Plus className="w-4 h-4 mr-1" /> New Community
          </Button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-border mb-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-muted/40 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">
            {activeTab === 'mine' ? 'You haven\'t joined any communities yet.' : 'No communities yet.'}
          </p>
          {isAuthenticated && (
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => router.push('/communities/new')}>
              Create one
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((c) => (
            <Link key={c.id} href={`/communities/${c.id}`}>
              <Card className="p-0 overflow-hidden hover:border-primary/40 transition-colors cursor-pointer h-full">
                {/* Cover */}
                <div className="h-20 bg-gradient-to-br from-primary/20 to-primary/5 relative">
                  {c.coverImage && (
                    <img src={c.coverImage} alt="" className="w-full h-full object-cover" />
                  )}
                  <div className="absolute bottom-0 translate-y-1/2 left-4">
                    <Avatar
                      src={c.avatar ?? undefined}
                      name={c.name}
                      size="md"
                      className="ring-2 ring-background"
                    />
                  </div>
                </div>
                <div className="pt-8 px-4 pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-foreground leading-tight line-clamp-1">{c.name}</h3>
                    {c.isPublic
                      ? <Globe className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                      : <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                    }
                  </div>
                  {c.description && (
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{c.description}</p>
                  )}
                  <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {c.memberCount.toLocaleString()} members
                    </span>
                    {c.role && (
                      <span className="uppercase tracking-wide text-primary font-medium">{c.role}</span>
                    )}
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
