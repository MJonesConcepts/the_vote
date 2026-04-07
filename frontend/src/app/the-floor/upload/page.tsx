'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, UploadCloud, Image as ImageIcon } from 'lucide-react';

import { Button, Card } from '@/components/ui';
import { channels, videos } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

const categories = ['Government', 'Community', 'Education', 'Environment', 'Technology', 'How-to', 'Other'];

export default function UploadVideoPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);

  const [myChannels, setMyChannels] = useState<any[]>([]);
  const [channelId, setChannelId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Government');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoType, setVideoType] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [isUploadingThumb, setIsUploadingThumb] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    channels
      .my()
      .then((res) => {
        setMyChannels(res.data ?? []);
        if (res.data?.[0]?.id) setChannelId(res.data[0].id);
      })
      .catch(() => setMyChannels([]));
  }, [isAuthenticated]);

  const handleVideoUpload = async (file: File) => {
    try {
      setIsUploadingVideo(true);
      const res = await videos.uploadVideo(file);
      setVideoUrl(res.data.url);
      setVideoType(res.data.mediaType);
    } catch (e) {
      setError('Video upload failed');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleThumbUpload = async (file: File) => {
    try {
      setIsUploadingThumb(true);
      const res = await videos.uploadThumbnail(file);
      setThumbnailUrl(res.data.url);
    } catch (e) {
      setError('Thumbnail upload failed');
    } finally {
      setIsUploadingThumb(false);
    }
  };

  const handleSubmit = async () => {
    if (!channelId) {
      setError('Select a channel');
      return;
    }
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    if (!videoUrl) {
      setError('Upload a video');
      return;
    }

    try {
      setError('');
      setIsSubmitting(true);
      const res = await videos.create({
        channelId,
        title: title.trim(),
        description: description.trim() || undefined,
        mediaUrl: videoUrl,
        mediaType: videoType || 'video/mp4',
        thumbnailUrl: thumbnailUrl || undefined,
        category,
      });
      router.push(`/the-floor/watch/${res.data.id}`);
    } catch (e) {
      setError('Failed to publish video');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isMounted) {
    return <div className="min-h-screen bg-[#0c1412]" />;
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0c1412] text-emerald-50 flex items-center justify-center p-6">
        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70 text-center">
          <p className="mb-4">Login to upload videos.</p>
          <Link href="/auth/login">
            <Button>Login</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-emerald-200/70 hover:text-emerald-50"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70">
          <h1 className="text-2xl font-display font-bold mb-2">Upload a video</h1>
          <p className="text-emerald-200/70 mb-6">Publish your content to The Floor.</p>

          {myChannels.length === 0 ? (
            <div className="rounded-lg border border-emerald-900/70 p-4 mb-4 bg-[#0c1412]">
              <p className="mb-2">You need a channel to upload videos.</p>
              <Link href="/the-floor/channel/create">
                <Button className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
                  Create channel
                </Button>
              </Link>
            </div>
          ) : null}

          <div className="space-y-5">
            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Channel</label>
              <select
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50"
              >
                {myChannels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50"
                placeholder="Video title"
              />
            </div>

            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50 min-h-[120px]"
                placeholder="Describe your video"
              />
            </div>

            <div>
              <label className="block text-sm text-emerald-200/70 mb-2">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-4 py-2 text-emerald-50"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-emerald-900/70 rounded-lg p-6 cursor-pointer bg-[#0c1412]">
                <UploadCloud className="w-6 h-6 text-emerald-200/70" />
                <span className="text-sm">
                  {isUploadingVideo ? 'Uploading video...' : videoUrl ? 'Video uploaded' : 'Upload video'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleVideoUpload(file);
                  }}
                />
              </label>

              <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-emerald-900/70 rounded-lg p-6 cursor-pointer bg-[#0c1412]">
                <ImageIcon className="w-6 h-6 text-emerald-200/70" />
                <span className="text-sm">
                  {isUploadingThumb ? 'Uploading thumbnail...' : thumbnailUrl ? 'Thumbnail uploaded' : 'Upload thumbnail'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleThumbUpload(file);
                  }}
                />
              </label>
            </div>

            {error ? <p className="text-sm text-red-400">{error}</p> : null}

            <div className="flex justify-end">
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting || myChannels.length === 0}
                className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              >
                {isSubmitting ? 'Publishing...' : 'Publish video'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
