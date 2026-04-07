'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { Globe, Users, Lock, Plus, X } from 'lucide-react';

import { Button, Input } from '@/components/ui';
import { memos, primers } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth';

type Visibility = 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';

type MediaFile = {
  id: string;
  file: File;
  preview: string;
};

type Props = {
  initialMediaLink?: string;
  onClose: () => void;
};

const categories = [
  'POLITICS',
  'TECHNOLOGY',
  'SCIENCE',
  'HEALTH',
  'EDUCATION',
  'ENVIRONMENT',
  'ECONOMY',
  'SOCIAL',
  'CIVIL',
  'OTHER',
];

export default function PrimerShareForm({ initialMediaLink, onClose }: Props) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC');
  const [voteOptions, setVoteOptions] = useState(['Yes', 'No', 'Unsure']);
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [mediaLinks, setMediaLinks] = useState<string[]>([]);
  const [mediaLinkInput, setMediaLinkInput] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [allowTextResponse, setAllowTextResponse] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const hasPrefilled = useRef(false);
  useEffect(() => {
    if (hasPrefilled.current) return;
    if (!initialMediaLink) return;
    try {
      const normalized = new URL(initialMediaLink).toString();
      setMediaLinks((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
      hasPrefilled.current = true;
    } catch {
      // ignore
    }
  }, [initialMediaLink]);

  const handleAddTag = () => {
    const tag = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (tag && !tags.includes(tag) && tags.length < 5) {
      setTags((prev) => [...prev, tag]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleAddOption = () => {
    if (voteOptions.length < 6) setVoteOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (voteOptions.length > 2) {
      setVoteOptions((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    setVoteOptions((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const addMediaFiles = async (files: FileList | null) => {
    if (!files) return;
    setError('');
    const maxTotal = 4;
    const newFiles: MediaFile[] = [];
    const linkCount = mediaLinks.length;

    for (const file of Array.from(files)) {
      if (mediaFiles.length + linkCount + newFiles.length >= maxTotal) break;
      if (file.size > 50 * 1024 * 1024) {
        showToast(`File "${file.name}" is too large. Max size is 50MB.`);
        continue;
      }
      const preview = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        if (file.type.startsWith('image/')) reader.readAsDataURL(file);
        else resolve(URL.createObjectURL(file));
      });
      newFiles.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        preview,
      });
    }
    if (mediaFiles.length + linkCount + newFiles.length > maxTotal) {
      setError('You can add up to 4 media items total.');
    }
    setMediaFiles((prev) => [...prev, ...newFiles]);
  };

  const removeMediaFile = (id: string) => {
    const file = mediaFiles.find((f) => f.id === id);
    if (file && file.preview.startsWith('blob:')) URL.revokeObjectURL(file.preview);
    setMediaFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleAddMediaLink = () => {
    const raw = mediaLinkInput.trim();
    if (!raw) return;
    setError('');
    const maxTotal = 4;
    if (mediaFiles.length + mediaLinks.length >= maxTotal) {
      setError('You can add up to 4 media items total.');
      return;
    }
    try {
      const url = new URL(raw);
      const normalized = url.toString();
      if (!mediaLinks.includes(normalized)) setMediaLinks((prev) => [...prev, normalized]);
      setMediaLinkInput('');
    } catch {
      setError('Please enter a valid URL.');
    }
  };

  const removeMediaLink = (url: string) => {
    setMediaLinks((prev) => prev.filter((u) => u !== url));
  };

  const getMediaPayload = async (links: string[] = mediaLinks) => {
    const files = mediaFiles.map((f) => f.file);
    const hasFiles = files.length > 0;
    const uploaded = hasFiles ? await memos.uploadMedia(files) : null;
    const uploadedUrls = uploaded?.data?.mediaUrls ?? [];
    const uploadedTypes = uploaded?.data?.mediaTypes ?? [];
    const linkUrls = links;
    const linkTypes = links.map(() => 'link');
    return {
      mediaUrls: [...uploadedUrls, ...linkUrls],
      mediaTypes: [...uploadedTypes, ...linkTypes],
    };
  };

  const visibilityOptions = [
    { value: 'PUBLIC', label: 'Public', icon: Globe, desc: 'Anyone can see' },
    { value: 'ASSOCIATES_ONLY', label: 'Associates', icon: Users, desc: 'Only associates' },
    { value: 'PRIVATE', label: 'Private', icon: Lock, desc: 'Only you' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isAuthenticated) {
      showToast('Please login to create a primer');
      return;
    }

    const trimmedContent = content.trim();
    if (!trimmedContent) return setError('Content is required');
    if (!title.trim()) return setError('Title is required');
    if (!category) return setError('Category is required');
    const validOptions = voteOptions.filter((o) => o.trim());
    if (validOptions.length < 2) return setError('At least 2 vote options are required');

    setIsSubmitting(true);
    try {
      const pending = mediaLinkInput.trim();
      let effectiveLinks = mediaLinks;
      if (pending) {
        try {
          const normalized = new URL(pending).toString();
          if (!mediaLinks.includes(normalized)) effectiveLinks = [...mediaLinks, normalized];
        } catch {
          setError('Please enter a valid URL.');
          setIsSubmitting(false);
          return;
        }
      }

      const { mediaUrls, mediaTypes } = await getMediaPayload(effectiveLinks);
      const result = await primers.create({
        title: title.trim(),
        content: trimmedContent,
        category,
        tags,
        mediaUrls,
        mediaTypes,
        visibility,
        options: validOptions,
        isAnonymous,
        allowTextResponse,
      });
      showToast('Primer created');
      onClose();
      router.push(`/primers/${result.data.id}`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create primer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const mediaItemCount = mediaFiles.length + mediaLinks.length;

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      {error && <p className="text-sm text-destructive">{error}</p>}

      <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Content</label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Share the context for this primer..."
          className="w-full min-h-[140px] bg-input border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Category</label>
        <div className="relative">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-input border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all appearance-none cursor-pointer"
          >
            <option value="">Select a category</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.charAt(0) + cat.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Vote Options</label>
        <div className="space-y-3">
          {voteOptions.map((option, index) => (
            <div key={index} className="flex gap-2">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder={`Option ${index + 1}`}
                  value={option}
                  onChange={(e) => handleOptionChange(index, e.target.value)}
                  className="w-full bg-input border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                />
              </div>
              {voteOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(index)}
                  className="p-3 rounded-xl bg-muted hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          ))}
          {voteOptions.length < 6 && (
            <button
              type="button"
              onClick={handleAddOption}
              className="flex items-center gap-2 px-4 py-2 text-sm text-primary hover:bg-primary/10 rounded-xl transition-all"
            >
              <Plus className="w-4 h-4" />
              Add option
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setAllowTextResponse((prev) => !prev)}
          className={clsx(
            'px-4 py-2 rounded-xl border-2 text-sm font-medium transition-all',
            allowTextResponse
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-border text-muted-foreground hover:border-primary/50'
          )}
        >
          {allowTextResponse ? 'Text Response: On' : 'Text Response: Off'}
        </button>
        <p className="text-xs text-muted-foreground self-center">
          When on, voters can add a short written response.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Tags (optional)</label>
        <div className="flex flex-wrap gap-2 mb-2">
          {tags.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 px-3 py-1 bg-primary/10 text-primary rounded-full text-sm">
              #{tag}
              <button type="button" onClick={() => handleRemoveTag(tag)} className="hover:text-destructive transition-colors">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder="Add a tag"
            className="flex-1 bg-input border border-border rounded-xl px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
          />
          <Button type="button" onClick={handleAddTag} variant="secondary" disabled={!tagInput.trim() || tags.length >= 5}>
            Add
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1">{tags.length}/5 tags</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Visibility</label>
        <div className="grid grid-cols-3 gap-3">
          {visibilityOptions.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setVisibility(option.value as Visibility)}
                className={clsx(
                  'p-4 rounded-xl border-2 transition-all text-center',
                  visibility === option.value
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border hover:border-primary/50 text-muted-foreground'
                )}
              >
                <Icon className="w-5 h-5 mx-auto mb-2" />
                <p className="text-sm font-medium">{option.label}</p>
                <p className="text-xs text-muted-foreground mt-1">{option.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setIsAnonymous((prev) => !prev)}
          className={clsx(
            'px-4 py-2 rounded-xl border-2 text-sm font-medium transition-all',
            isAnonymous
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-border text-muted-foreground hover:border-primary/50'
          )}
        >
          {isAnonymous ? 'Anonymous: On' : 'Anonymous: Off'}
        </button>
      </div>

      <div className="rounded-xl border border-border bg-muted/30 p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Media</p>
            <p className="text-xs text-muted-foreground">
              Images, videos, or audio (max 50MB each, up to 4 files)
            </p>
          </div>
          <div className="text-xs text-muted-foreground">{mediaItemCount}/4</div>
        </div>

        <input
          type="file"
          accept="image/*,video/*,audio/*"
          multiple
          className="hidden"
          id="primer-media-input"
          onChange={(e) => addMediaFiles(e.target.files)}
        />
        <label
          htmlFor="primer-media-input"
          className="block w-full rounded-xl border-2 border-dashed border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground hover:border-primary/50 hover:bg-muted/60 transition-all cursor-pointer"
        >
          Drop files here or click to upload
        </label>

        {mediaFiles.length > 0 && (
          <div className="grid grid-cols-2 gap-3 mt-4">
            {mediaFiles.map((file) => (
              <div key={file.id} className="relative rounded-xl overflow-hidden border border-border">
                {file.file.type.startsWith('image/') ? (
                  <img src={file.preview} alt="Upload preview" className="w-full h-32 object-cover" />
                ) : file.file.type.startsWith('video/') ? (
                  <video src={file.preview} className="w-full h-32 object-cover" />
                ) : (
                  <div className="w-full h-32 flex items-center justify-center text-sm text-muted-foreground">
                    {file.file.name}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeMediaFile(file.id)}
                  className="absolute top-2 right-2 rounded-full bg-black/60 text-white p-1 hover:bg-black/80"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4">
          <label className="block text-sm font-medium text-foreground mb-2">
            Media link (YouTube, Facebook, etc.)
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="https://www.youtube.com/watch?v=..."
              value={mediaLinkInput}
              onChange={(e) => setMediaLinkInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddMediaLink();
                }
              }}
              className="flex-1 bg-input border border-border rounded-xl px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
            />
            <Button type="button" onClick={handleAddMediaLink} variant="secondary">
              Add link
            </Button>
          </div>
          {mediaLinks.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {mediaLinks.map((url) => (
                <span key={url} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted text-sm text-foreground">
                  {url.length > 40 ? `${url.slice(0, 40)}...` : url}
                  <button type="button" onClick={() => removeMediaLink(url)} className="hover:text-destructive transition-colors">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Up to 4 total media items (files + links)
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting} className="flex-1">
          Create Vote
        </Button>
      </div>
    </form>
  );
}
