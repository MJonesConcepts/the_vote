'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { clsx } from 'clsx';
import {
  PenSquare,
  Lightbulb,
  Image as ImageIcon,
  X,
  Plus,
  Globe,
  Lock,
  Users,
  ChevronDown,
} from 'lucide-react';

import { Card, Button, Input } from '@/components/ui';
import { posts, primers, memos } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type ContentType = 'post' | 'primer';
type Visibility = 'PUBLIC' | 'ASSOCIATES' | 'PRIVATE';

interface MediaFile {
  id: string;
  file: File;
  preview: string;
}

const categories = [
  'POLITICS',
  'TECHNOLOGY',
  'SCIENCE',
  'HEALTH',
  'EDUCATION',
  'ENVIRONMENT',
  'ECONOMY',
  'SOCIAL',
  'ENTERTAINMENT',
  'SPORTS',
  'LIFESTYLE',
  'OTHER',
];

export default function CreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAuthStore();

  const normalizeType = (value: string | null): ContentType => {
    if (value === 'primer' || value === 'post') return value;
    if (value === 'proposition') return 'primer';
    return 'post';
  };

  const initialType = normalizeType(searchParams.get('type'));

  const [contentType, setContentType] = useState<ContentType>(initialType);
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

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) router.push('/auth/login');
  }, [isAuthenticated, router]);

  // Keep content type in sync with ?type=primer links
  useEffect(() => {
    setContentType(initialType);
  }, [initialType]);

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

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;

    const files = Array.from(e.target.files);
    const newMediaFiles: MediaFile[] = [];
    const maxTotal = 4;

    for (const file of files) {
      if (mediaFiles.length + mediaLinks.length + newMediaFiles.length >= maxTotal) break;

      if (file.size > 50 * 1024 * 1024) {
        alert(`File "${file.name}" is too large. Max size is 50MB.`);
        continue;
      }

      const preview = await new Promise<string>((resolve) => {
        if (file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        } else {
          resolve(URL.createObjectURL(file));
        }
      });

      newMediaFiles.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        preview,
      });
    }

    setMediaFiles((prev) => [...prev, ...newMediaFiles]);
    e.target.value = '';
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
      if (mediaLinks.includes(normalized)) {
        setMediaLinkInput('');
        return;
      }
      setMediaLinks((prev) => [...prev, normalized]);
      setMediaLinkInput('');
    } catch {
      setError('Please enter a valid URL.');
    }
  };

  const removeMediaLink = (url: string) => {
    setMediaLinks((prev) => prev.filter((u) => u !== url));
  };

  // Build both arrays the backend expects
  const getMediaPayload = async (
    links: string[] = mediaLinks
  ): Promise<{ mediaUrls: string[]; mediaTypes: string[] }> => {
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
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!content.trim()) return setError('Content is required');

    if (contentType === 'primer' && !title.trim()) {
      return setError('Title is required');
    }

    if (contentType === 'primer' && !category) {
      return setError('Category is required');
    }

    if (contentType === 'primer') {
      const validOptions = voteOptions.filter((o) => o.trim());
      if (validOptions.length < 2) return setError('At least 2 vote options are required');
    }

    setIsSubmitting(true);

    try {
      const pending = mediaLinkInput.trim();
      let effectiveLinks = mediaLinks;

      if (pending) {
        try {
          const url = new URL(pending);
          const normalized = url.toString();
          if (!mediaLinks.includes(normalized)) {
            effectiveLinks = [...mediaLinks, normalized];
          }
        } catch {
          setError('Please enter a valid URL.');
          setIsSubmitting(false);
          return;
        }
      }

      const { mediaUrls, mediaTypes } = await getMediaPayload(effectiveLinks);

      if (contentType === 'post') {
        // ✅ Use an object payload so you can include mediaTypes & isAnonymous later if needed
        const result = await posts.create({
          content,
          mediaUrls,
          mediaTypes,
          visibility,
          isAnonymous,
        });

        router.push(`/posts/${result.data.id}`);
        return;
      }

      if (contentType === 'primer') {
        const validOptions = voteOptions.filter((o) => o.trim());
        const result = await primers.create({
          title,
          content,
          category,
          tags,
          mediaUrls,
          mediaTypes,
          visibility,
          options: validOptions,
          isAnonymous,
          allowTextResponse,
        });

        router.push(`/primers/${result.data.id}`);
        return;
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create');
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibilityOptions = [
    { value: 'PUBLIC', label: 'Public', icon: Globe, desc: 'Anyone can see' },
    { value: 'ASSOCIATES', label: 'Associates', icon: Users, desc: 'Only associates' },
    { value: 'PRIVATE', label: 'Private', icon: Lock, desc: 'Only you' },
  ];

  return (
    <div className="h-full overflow-y-auto py-4">
      <div className="max-w-2xl mx-auto">
        <Card className="p-8">
          {/* Type selector */}
          <div className="flex gap-2 p-1 bg-muted/50 rounded-xl mb-8">
            <button
              type="button"
              onClick={() => setContentType('post')}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition-all',
                contentType === 'post'
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <PenSquare className="w-4 h-4" />
              <span className="font-medium">Post</span>
            </button>

            <button
              type="button"
              onClick={() => setContentType('primer')}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition-all',
                contentType === 'primer'
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Lightbulb className="w-4 h-4" />
              <span className="font-medium">Primer</span>
            </button>

          </div>

          {/* Type description */}
          <div className="mb-6 p-4 bg-primary/5 border border-primary/20 rounded-xl">
          {contentType === 'post' && (
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">Post:</strong> Share thoughts, updates, or media
              with your network.
            </p>
          )}
          {contentType === 'primer' && (
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">Primer:</strong> Create an idea with vote options
              that can later convert into a proposition.
            </p>
          )}
        </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm">
                {error}
              </div>
            )}

            {contentType === 'primer' && (
              <Input
                label="Title"
                placeholder="Give your content a title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            )}

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                {contentType === 'post' ? "What's on your mind?" : 'Content'}
              </label>
              <textarea
                placeholder={
                  contentType === 'post'
                    ? 'Share your thoughts...'
                    : 'Explain what the community should vote on...'
                }
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full min-h-[150px] bg-input border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all resize-none"
                required
              />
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

            {/* Media Upload */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Media (optional)</label>

              {mediaFiles.length + mediaLinks.length < 4 && (
                <label className="block border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/50 transition-all">
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <div className="flex items-center justify-center gap-4 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <ImageIcon className="w-5 h-5 text-primary" />
                    </div>
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">
                    Drop files here or click to upload
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Images, videos, or audio (max 50MB each, up to 4 files)
                  </p>
                </label>
              )}

              {mediaFiles.length > 0 && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  {mediaFiles.map((file) => (
                    <div
                      key={file.id}
                      className="relative rounded-xl overflow-hidden bg-muted border border-border group"
                    >
                      {file.file.type.startsWith('image/') ? (
                        <img src={file.preview} alt="Upload preview" className="w-full h-32 object-cover" />
                      ) : file.file.type.startsWith('video/') ? (
                        <video src={file.preview} className="w-full h-32 object-cover" />
                      ) : (
                        <div className="w-full h-32 flex items-center justify-center bg-gradient-to-br from-blue-500/20 to-purple-500/20">
                          <span className="text-sm text-muted-foreground">{file.file.name}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => removeMediaFile(file.id)}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center text-white transition-all"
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
                  <Button type="button" variant="secondary" onClick={handleAddMediaLink}>
                    Add link
                  </Button>
                </div>

                {mediaLinks.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {mediaLinks.map((url) => (
                      <span
                        key={url}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted text-sm text-foreground"
                      >
                        {url.length > 40 ? `${url.slice(0, 40)}…` : url}
                        <button
                          type="button"
                          onClick={() => removeMediaLink(url)}
                          className="text-muted-foreground hover:text-destructive transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-xs text-muted-foreground mt-1">
                  Up to 4 total media items (files + links)
                </p>
              </div>
            </div>

            {contentType === 'primer' && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Category</label>
                <div className="relative">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-input border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all appearance-none cursor-pointer"
                    required
                  >
                    <option value="">Select a category</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0) + cat.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                </div>
              </div>
            )}

            {contentType === 'primer' && (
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
                          className={clsx(
                            'w-full bg-input border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all',
                            option.trim() ? 'border-primary bg-primary/5' : 'border-border'
                          )}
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
            )}

            {contentType === 'primer' && (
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
            )}

            {contentType === 'primer' && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Tags (optional)</label>

                <div className="flex flex-wrap gap-2 mb-2">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-primary/10 text-primary rounded-full text-sm"
                    >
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
                    placeholder="Add a tag..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    className="flex-1 bg-input border border-border rounded-xl px-4 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                  />
                  <Button type="button" onClick={handleAddTag} variant="secondary" disabled={!tagInput.trim() || tags.length >= 5}>
                    Add
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground mt-1">{tags.length}/5 tags</p>
              </div>
            )}

            {/* Visibility */}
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
                      <p className="text-xs opacity-70">{option.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Button type="button" variant="secondary" onClick={() => router.back()} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting} className="flex-1">
                {contentType === 'post' && 'Post'}
                {contentType === 'primer' && 'Create Vote'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}


