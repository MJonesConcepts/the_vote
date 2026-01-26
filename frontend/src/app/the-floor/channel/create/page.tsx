'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, UploadCloud } from 'lucide-react';

import { Button, Card, Avatar } from '@/components/ui';
import { channels } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function CreateChannelPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (file: File) => {
    try {
      setIsUploading(true);
      const res = await channels.uploadAvatar(file);
      setAvatarUrl(res.data.url);
    } catch (e) {
      setError('Failed to upload avatar');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Channel name is required');
      return;
    }
    try {
      setError('');
      setIsSubmitting(true);
      const res = await channels.create({
        name: name.trim(),
        description: description.trim() || undefined,
        avatar: avatarUrl || undefined,
      });
      router.push(`/the-floor/channel/${res.data.id}?created=1`);
    } catch (e) {
      setError('Unable to create channel');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0c1412] text-emerald-50 flex items-center justify-center p-6">
        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70 text-center">
          <p className="mb-4">Login to create a channel.</p>
          <Link href="/auth/login">
            <Button>Login</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-emerald-200/70 hover:text-emerald-50"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70">
          <h1 className="text-2xl font-display font-bold mb-2">Create Channel</h1>
          <p className="text-emerald-200/70 mb-6">Set up your creator space on The Floor.</p>

          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl || user?.avatar} name={user?.displayName} size="lg" />
              <div>
                <label className="block text-sm text-emerald-200/70 mb-2">Channel avatar</label>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-900/50 hover:bg-emerald-900/70 cursor-pointer">
                  <UploadCloud className="w-4 h-4" />
                  <span>{isUploading ? 'Uploading...' : 'Upload image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUpload(file);
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Channel name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50"
                placeholder="e.g. Civic Lens"
              />
            </div>

            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50 min-h-[120px]"
                placeholder="Tell viewers what your channel is about..."
              />
            </div>

            {error ? <p className="text-sm text-red-400">{error}</p> : null}

            <div className="flex justify-end">
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              >
                {isSubmitting ? 'Creating...' : 'Create channel'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
