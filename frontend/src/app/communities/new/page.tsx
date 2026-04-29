'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Globe, Lock } from 'lucide-react';
import { Card, Button, Input } from '@/components/ui';
import { communities } from '@/lib/api';

export default function NewCommunityPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', description: '', rules: '', isPublic: true });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { setError('Community name is required'); return; }
    setIsLoading(true);
    setError('');
    try {
      const res = await communities.create({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        rules: form.rules.trim() || undefined,
        isPublic: form.isPublic,
      });
      router.push(`/communities/${res.data.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create community');
      setIsLoading(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-6">
      <button onClick={() => router.back()} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <h1 className="text-2xl font-bold text-foreground mb-6">Create a Community</h1>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Community Name *</label>
            <Input
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Cape Town Climate Action"
              maxLength={80}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="What is this community about?"
              rows={3}
              maxLength={500}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Rules</label>
            <textarea
              value={form.rules}
              onChange={(e) => set('rules', e.target.value)}
              placeholder="Community rules and guidelines (optional)"
              rows={3}
              maxLength={1000}
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {/* Privacy */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">Privacy</label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: true, icon: Globe, label: 'Public', desc: 'Anyone can join and see posts' },
                { value: false, icon: Lock, label: 'Private', desc: 'Members join by invite code only' },
              ].map(({ value, icon: Icon, label, desc }) => (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => set('isPublic', value)}
                  className={`flex flex-col items-start gap-1 p-3 rounded-lg border text-left transition-colors ${
                    form.isPublic === value
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium text-foreground">{label}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{desc}</span>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex gap-3 pt-2">
            <Button type="submit" isLoading={isLoading} className="flex-1">
              Create Community
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
