'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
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
  Megaphone,
  BadgeDollarSign,
  ClipboardList,
  Bell,
  MessageCircle,
} from 'lucide-react';

import { Card, Button, Input } from '@/components/ui';
import { posts, primers, drafts, propositions, adposts, memos, notifications, users, communities, API_URL, ApiError, type MemoType } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import RichTextEditor from '@/components/richtext/RichTextEditor';
import { detectMedia, type PastedMedia } from '@/lib/mediaPaste';
import MediaPastePreview from '@/components/media/MediaPastePreview';

type ContentType =
  | 'post'
  | 'primer'
  | 'draft'
  | 'proposition'
  | 'public_service'
  | 'adpost'
  | 'notification'
  | 'memo';
type Visibility = 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';

interface MediaFile {
  id: string;
  file: File;
  preview: string;
}

type FieldErrorKey =
  | 'title'
  | 'content'
  | 'category'
  | 'options'
  | 'notificationTargets'
  | 'memoRecipient'
  | 'mediaLinkInput';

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
  const { isAuthenticated, user } = useAuthStore();
  const isSuperuser = user?.role === 'SUPERUSER';
  const [typeParam, setTypeParam] = useState<string | null>(null);
  const [mediaLinkParam, setMediaLinkParam] = useState<string | null>(null);
  const [editParam, setEditParam] = useState<string | null>(null);
  const [communityParam, setCommunityParam] = useState<string | null>(null);
  const [paramsReady, setParamsReady] = useState(false);

  // Read URL params on the client to avoid static export failures.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    setTypeParam(sp.get('type'));
    setMediaLinkParam(sp.get('mediaLink'));
    setEditParam(sp.get('edit'));
    setCommunityParam(sp.get('community'));
    setParamsReady(true);
  }, []);

  const normalizeType = (value: string | null, allowSuperuser: boolean): ContentType => {
    const raw = (value || '').toLowerCase();
    if (allowSuperuser) {
      if (
        raw === 'public_service' ||
        raw === 'adpost' ||
        raw === 'primer' ||
        raw === 'proposition' ||
        raw === 'notification' ||
        raw === 'memo'
      ) {
        return raw as ContentType;
      }
      if (raw === 'draft') return 'primer';
      if (raw === 'post') return 'public_service';
      return 'public_service';
    }

    if (raw === 'primer' || raw === 'draft' || raw === 'post' || raw === 'adpost') return raw as ContentType;
    if (raw === 'proposition') return 'primer';
    return 'post';
  };

  const initialType = communityParam
    ? ((typeParam === 'primer' || typeParam === 'draft') ? typeParam : 'draft')
    : normalizeType(typeParam, isSuperuser);

  const [contentType, setContentType] = useState<ContentType>(initialType);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [richContent, setRichContent] = useState<string>('');
  const [richContentText, setRichContentText] = useState<string>('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC');
  const [voteOptions, setVoteOptions] = useState(['Yes', 'No', 'Unsure']);
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [mediaLinks, setMediaLinks] = useState<string[]>([]);
  const [mediaLinkInput, setMediaLinkInput] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [allowTextResponse, setAllowTextResponse] = useState(false);
  const [votingPeriodDays, setVotingPeriodDays] = useState(42);
  const [yayThreshold, setYayThreshold] = useState(10);
  const [pastedMedia, setPastedMedia] = useState<PastedMedia | null>(null);
  const [notificationScope, setNotificationScope] = useState<'all' | 'single' | 'multiple'>('single');
  const [notificationTargets, setNotificationTargets] = useState('');
  const [memoRecipient, setMemoRecipient] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldErrorKey, string>>>({});
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPrimerId, setEditingPrimerId] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const isEditingMode = Boolean(editParam);
  const editLoadSeqRef = useRef(0);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) router.push('/auth/login');
  }, [isAuthenticated, router]);

  // Keep content type in sync with ?type=primer links
  useEffect(() => {
    setContentType(initialType);
  }, [initialType]);

  const hasPrefilledLink = useRef(false);
  useEffect(() => {
    if (hasPrefilledLink.current) return;
    const raw = mediaLinkParam;
    if (!raw) return;
    try {
      const url = new URL(raw);
      const normalized = url.toString();
      setMediaLinks((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
      hasPrefilledLink.current = true;
    } catch {
      // ignore invalid url
    }
  }, [mediaLinkParam]);

  useEffect(() => {
    if (!paramsReady) return;
    const resolvedEditType = normalizeType(typeParam, isSuperuser);
    const loadType = isEditingMode ? resolvedEditType : contentType;
    const extractIdCandidates = (raw: string | null): string[] => {
      const base = String(raw || '').trim();
      if (!base || base === 'undefined' || base === 'null') return [];
      const decoded = (() => {
        try {
          return decodeURIComponent(base);
        } catch {
          return base;
        }
      })();
      const out = new Set<string>();
      if (decoded) out.add(decoded);
      const oid = decoded.match(/[a-f0-9]{24}/i)?.[0];
      if (oid) out.add(oid);
      try {
        const parsed = JSON.parse(decoded);
        const poid = String(parsed?.$oid || parsed?.id || parsed?._id || '').trim();
        if (poid) out.add(poid);
      } catch {
        // ignore
      }
      return Array.from(out).filter(Boolean);
    };

    const candidates = extractIdCandidates(editParam);
    if (candidates.length === 0) {
      if (editParam) setError('Invalid edit target. Please open edit from the item menu again.');
      return;
    }
    const loadSeq = ++editLoadSeqRef.current;
    const isStale = () => loadSeq !== editLoadSeqRef.current;

    setEditingAdId(null);
    setEditingPostId(null);
    setEditingPrimerId(null);
    setEditingDraftId(null);

    const applyContent = (raw: string) => {
      setContent(raw || '');
      setRichContent(raw || '');
      try {
        const parsed = JSON.parse(raw || '');
        if (parsed?.text) setRichContentText(parsed.text);
        else setRichContentText(raw || '');
      } catch {
        setRichContentText(raw || '');
      }
    };

    const applyCommon = (item: any) => {
      if (isStale()) return;
      setTitle(String(item?.title || ''));
      setCategory(String(item?.category || ''));
      setTags(Array.isArray(item?.tags) ? item.tags : []);
      setVisibility(((item?.visibility as Visibility) || 'PUBLIC'));
      setIsAnonymous(Boolean(item?.isAnonymous));
      setAllowTextResponse(Boolean(item?.allowTextResponse));
      const rawOptions = Array.isArray(item?.options)
        ? item.options
        : Array.isArray(item?.poll?.options)
          ? item.poll.options
          : Array.isArray(item?.voteOptions)
            ? item.voteOptions
            : [];
      const normalizedOptions = rawOptions
        .map((opt: any) => {
          if (typeof opt === 'string') return opt.trim();
          if (opt && typeof opt === 'object') return String(opt.text || opt.label || opt.value || '').trim();
          return '';
        })
        .filter(Boolean);
      setVoteOptions(normalizedOptions.length >= 2 ? normalizedOptions : ['Yes', 'No', 'Unsure']);
      const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
      const rawMediaUrls = Array.isArray(item?.mediaUrls)
        ? item.mediaUrls
        : Array.isArray(item?.media)
          ? item.media
          : Array.isArray(item?.attachments)
            ? item.attachments
            : [];
      const normalizedMedia = rawMediaUrls
        .map((u: any) => {
          if (typeof u === 'string') return u.trim();
          if (u && typeof u === 'object') {
            return String(u.url || u.src || u.path || u.mediaUrl || '').trim();
          }
          return '';
        })
        .filter(Boolean)
        .map((u: string) => (u.startsWith('http') ? u : `${apiOrigin}${u.startsWith('/') ? '' : '/'}${u}`));
      setMediaLinks(normalizedMedia);
      applyContent(String(item?.content || ''));
    };

    setError('');

    const loadFirst = async <T,>(fn: (id: string) => Promise<T>) => {
      let lastErr: any = null;
      for (const c of candidates) {
        try {
          return await fn(c);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    };

    const run = async () => {
      if (loadType === 'adpost') {
        setEditingAdId(candidates[0]);
        try {
          const res: any = await loadFirst((id) => adposts.getById(id));
          if (isStale()) return;
          const ad = res.data;
          applyCommon(ad);
          setLinkUrl(ad.linkUrl || '');
        } catch {
          if (!isStale()) setError('Failed to load ad for editing');
        }
        return;
      }

      if (loadType === 'post' || loadType === 'public_service') {
        setEditingPostId(candidates[0]);
        try {
          const res: any = await loadFirst((id) => posts.getById(id));
          if (isStale()) return;
          applyCommon(res.data);
        } catch (err: any) {
          if (isStale()) return;
          console.error('Failed to load post for editing', {
            candidates,
            message: err?.message,
            status: err?.status,
            raw: err,
          });
          setError(`Failed to load post for editing (${err?.message || 'unknown error'})`);
        }
        return;
      }

      if (loadType === 'primer') {
        setEditingPrimerId(candidates[0]);
        try {
          const res: any = await loadFirst((id) => primers.getById(id));
          if (isStale()) return;
          applyCommon(res.data);
        } catch {
          if (!isStale()) setError('Failed to load primer for editing');
        }
        return;
      }

      if (loadType === 'draft') {
        setEditingDraftId(candidates[0]);
        try {
          const res: any = await loadFirst((id) => drafts.getById(id));
          if (isStale()) return;
          applyCommon(res.data);
        } catch {
          if (!isStale()) setError('Failed to load draft for editing');
        }
      }
    };

    run();
  }, [editParam, contentType, isEditingMode, isSuperuser, paramsReady, typeParam]);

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
    setFieldErrors((prev) => ({ ...prev, options: undefined }));
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;

    const files = Array.from(e.target.files);
    const newMediaFiles: MediaFile[] = [];
    const maxTotal = 4;
    const linkCount = supportsMediaLinks ? mediaLinks.length : 0;

    for (const file of files) {
      if (mediaFiles.length + linkCount + newMediaFiles.length >= maxTotal) break;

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
    setFieldErrors((prev) => ({ ...prev, mediaLinkInput: undefined }));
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
      setError('Please fix the highlighted field.');
      setFieldErrors((prev) => ({
        ...prev,
        mediaLinkInput: 'Please enter a valid URL.',
      }));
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

  const deriveMemoType = (files: MediaFile[], text: string): MemoType => {
    if (text.trim()) return 'TEXT';
    if (files.length === 0) return 'TEXT';
    const kinds = new Set(
      files.map((item) => {
        const type = item.file.type;
        if (type.startsWith('image/')) return 'image';
        if (type.startsWith('video/')) return 'video';
        if (type.startsWith('audio/')) return 'audio';
        return 'file';
      })
    );
    if (kinds.size === 1) {
      const [kind] = Array.from(kinds);
      if (kind === 'image') return 'IMAGE';
      if (kind === 'video') return 'VIDEO';
      if (kind === 'audio') return 'AUDIO';
    }
    return 'FILE';
  };

  const getMemoMediaPayload = async (): Promise<{
    mediaUrls: string[];
    mediaTypes: string[];
    memoType: MemoType;
  }> => {
    const files = mediaFiles.map((f) => f.file);
    if (files.length === 0) {
      return { mediaUrls: [], mediaTypes: [], memoType: 'TEXT' };
    }
    const uploaded = await memos.uploadMedia(files);
    const uploadedUrls = uploaded?.data?.mediaUrls ?? [];
    const uploadedTypes = uploaded?.data?.mediaTypes ?? [];
    return {
      mediaUrls: uploadedUrls,
      mediaTypes: uploadedTypes,
      memoType: deriveMemoType(mediaFiles, content),
    };
  };

  const resolveRecipientId = async (input: string): Promise<string> => {
    const cleaned = input.trim().replace(/^@/, '');
    if (!cleaned) throw new Error('Recipient is required');

    try {
      const byUsername = await users.getByUsername(cleaned);
      if (byUsername?.data?.id) return byUsername.data.id;
    } catch {
      // ignore and try by id
    }

    try {
      const byId = await users.getById(cleaned);
      if (byId?.data?.id) return byId.data.id;
    } catch {
      // ignore
    }

    throw new Error('Recipient not found');
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const trimmedContent = useRichEditor ? richContentText.trim() : content.trim();
    const submitContent = useRichEditor
      ? (richContent || JSON.stringify({ type: 'richtext', html: '', text: '' }))
      : trimmedContent;
    const contentBytes = new TextEncoder().encode(submitContent).length;
    const hasInlineDataImage =
      useRichEditor &&
      /<img[^>]+src=["']data:image\//i.test(
        (() => {
          try {
            const parsed = JSON.parse(submitContent);
            return String(parsed?.html || '');
          } catch {
            return submitContent;
          }
        })()
      );
    const isPostContent =
      contentType === 'post' || contentType === 'public_service' || contentType === 'adpost';

    if (contentType === 'notification' && !trimmedContent) {
      setFieldErrors({ content: 'Notification body is required.' });
      return setError('Please fix the highlighted field.');
    }

    if (contentType === 'memo' && !trimmedContent && mediaFiles.length === 0) {
      setFieldErrors({ content: 'Memo content or media is required.' });
      return setError('Please fix the highlighted field.');
    }

    if (contentType !== 'notification' && contentType !== 'memo' && !trimmedContent) {
      setFieldErrors({ content: 'Content is required.' });
      return setError('Please fix the highlighted field.');
    }

    if (hasInlineDataImage) {
      setFieldErrors({
        content:
          'Inline pasted images are too large for submission. Use "Upload Image" in the editor or the media uploader below.',
      });
      return setError('Please fix the highlighted field.');
    }

    if (contentBytes > 900_000) {
      setFieldErrors({
        content:
          'Content is too large to submit. Reduce embedded media/text size and try again.',
      });
      return setError('Please fix the highlighted field.');
    }

    if ((contentType === 'primer' || contentType === 'draft' || contentType === 'proposition') && !title.trim()) {
      setFieldErrors({ title: 'Title is required.' });
      return setError('Please fix the highlighted field.');
    }

    if ((contentType === 'primer' || contentType === 'draft' || contentType === 'proposition') && title.trim().length < 5) {
      setFieldErrors({ title: 'Title must be at least 5 characters.' });
      return setError('Please fix the highlighted field.');
    }

    if ((contentType === 'primer' || contentType === 'draft' || contentType === 'proposition') && trimmedContent.length < 20) {
      setFieldErrors({ content: 'Content must be at least 20 characters.' });
      return setError('Please fix the highlighted field.');
    }

    if ((contentType === 'primer' || contentType === 'draft' || contentType === 'proposition') && !category) {
      setFieldErrors({ category: 'Category is required.' });
      return setError('Please fix the highlighted field.');
    }

    if (
      isEditingMode &&
      ((contentType === 'adpost' && !editingAdId) ||
        ((contentType === 'post' || contentType === 'public_service') && !editingPostId) ||
        (contentType === 'primer' && !editingPrimerId) ||
        (contentType === 'draft' && !editingDraftId))
    ) {
      return setError('Edit target was not loaded. Please reopen edit from the item menu.');
    }

    if (contentType === 'notification' && notificationScope !== 'all' && !notificationTargets.trim()) {
      setFieldErrors({ notificationTargets: 'Please provide at least one recipient.' });
      return setError('Please fix the highlighted field.');
    }

    if (contentType === 'memo' && !memoRecipient.trim()) {
      setFieldErrors({ memoRecipient: 'Recipient user ID or username is required.' });
      return setError('Please fix the highlighted field.');
    }

    if (contentType === 'primer' || contentType === 'draft' || contentType === 'proposition') {
      const validOptions = voteOptions.filter((o) => o.trim());
      if (validOptions.length < 2) {
        setFieldErrors({ options: 'At least 2 vote options are required.' });
        return setError('Please fix the highlighted field.');
      }
    }

    setIsSubmitting(true);

    try {
      if (contentType === 'notification') {
        const payload: {
          receiverId?: string;
          receiverIds?: string[];
          broadcast?: boolean;
          type?: string;
          title?: string;
          body: string;
        } = {
          type: 'SYSTEM',
          title: title.trim() || undefined,
          body: trimmedContent,
        };

        if (notificationScope === 'all') {
          payload.broadcast = true;
        } else {
          const targets = notificationTargets
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          if (targets.length === 0) {
            setFieldErrors({ notificationTargets: 'Please provide at least one recipient.' });
            setError('Please fix the highlighted field.');
            setIsSubmitting(false);
            return;
          }
          if (notificationScope === 'single') {
            payload.receiverId = targets[0];
          } else {
            payload.receiverIds = targets;
          }
        }

        await notifications.adminSend(payload);
        router.push('/notifications');
        return;
      }

      if (contentType === 'memo') {
        const recipientId = await resolveRecipientId(memoRecipient);
        const convo = await memos.startConversation(recipientId);
        const { mediaUrls, mediaTypes, memoType } = await getMemoMediaPayload();

          await memos.sendMemo(convo.data.conversationId, {
            content: trimmedContent || undefined,
            mediaUrls,
            mediaTypes,
            memoType,
          });

        router.push(`/memos?user=${encodeURIComponent(recipientId)}`);
        return;
      }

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
          setError('Please fix the highlighted field.');
          setFieldErrors((prev) => ({
            ...prev,
            mediaLinkInput: 'Please enter a valid URL.',
          }));
          setIsSubmitting(false);
          return;
        }
      }

      const { mediaUrls, mediaTypes } = await getMediaPayload(effectiveLinks);

      if (contentType === 'adpost') {
        const payload = {
          title: title.trim() || undefined,
          content: submitContent,
          mediaUrls,
          mediaTypes,
          linkUrl: linkUrl.trim() || undefined,
          visibility,
          isAnonymous: false,
        };
        const result = editingAdId
          ? await adposts.update(editingAdId, payload)
          : await adposts.create(payload);

        router.push(`/settings?tab=ads&created=${encodeURIComponent(result.data.id)}`);
        return;
      }

      if (isPostContent) {
        const postType =
          contentType === 'public_service'
            ? ('PUBLIC_SERVICE' as const)
            : undefined;

        const payload = {
          content: submitContent,
          mediaUrls,
          mediaTypes,
          visibility,
          isAnonymous: contentType === 'post' ? isAnonymous : false,
          postType,
        };
        const result = editingPostId
          ? await posts.update(editingPostId, payload)
          : await posts.create(payload);

        router.push(`/posts/${result.data.id}`);
        return;
      }

      if (contentType === 'primer' || contentType === 'draft') {
        const validOptions = voteOptions.filter((o) => o.trim());
        const payload = {
          title: title.trim(),
          content: submitContent,
          category,
          tags,
          mediaUrls,
          mediaTypes,
          visibility,
          options: validOptions,
          isAnonymous,
          allowTextResponse,
          votingPeriodDays,
          ...(communityParam ? { communityId: communityParam, yayThreshold } : {}),
        };
        const editingId = contentType === 'draft' ? editingDraftId : editingPrimerId;
        const result = editingId
          ? await (contentType === 'draft' ? drafts : primers).update(editingId, payload as any)
          : communityParam
            ? contentType === 'draft'
              ? await communities.createDraft(communityParam, payload as any)
              : await communities.createPrimer(communityParam, payload as any)
            : await (contentType === 'draft' ? drafts : primers).create(payload as any);

        if (communityParam) {
          router.push(`/communities/${communityParam}?tab=${contentType === 'primer' ? 'primers' : 'drafts'}`);
        } else {
          router.push(contentType === 'draft' ? `/drafts/${result.data.id}` : `/primers/${result.data.id}`);
        }
        return;
      }

      if (contentType === 'proposition') {
        const validOptions = voteOptions.filter((o) => o.trim());
        const result = await propositions.create({
          title: title.trim(),
          content: submitContent,
          category,
          tags,
          mediaUrls,
          mediaTypes,
          visibility,
          options: validOptions,
          isAnonymous,
          allowTextResponse,
        });

        router.push(`/propositions/${result.data.id}`);
        return;
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 413) {
        setFieldErrors((prev) => ({
          ...prev,
          content:
            'Your request is too large. Remove large embedded content/media and try again.',
        }));
        setError(
          'Upload is too large for the server limit (413). Use uploaded media URLs instead of embedded/base64 media.'
        );
      } else if (err instanceof ApiError && Array.isArray(err.body?.errors) && err.body.errors.length > 0) {
        const nextErrors: Partial<Record<FieldErrorKey, string>> = {};
        for (const issue of err.body.errors) {
          const rawField = String(issue?.field || '').replace(/^body\./, '');
          const message = String(issue?.message || 'Invalid value');
          if (rawField === 'title') nextErrors.title = message;
          else if (rawField === 'content') nextErrors.content = message;
          else if (rawField === 'category') nextErrors.category = message;
          else if (rawField === 'options') nextErrors.options = message;
          else if (rawField.startsWith('options.')) nextErrors.options = message;
          else if (rawField === 'receiverId' || rawField === 'receiverIds') nextErrors.notificationTargets = message;
          else if (rawField === 'memoRecipient') nextErrors.memoRecipient = message;
          else if (rawField === 'mediaUrls' || rawField.startsWith('mediaUrls.')) nextErrors.mediaLinkInput = message;
        }
        setFieldErrors(nextErrors);
        setError('Please review the highlighted fields.');
      } else {
        if (contentType === 'memo' && String(err?.message || '').toLowerCase().includes('recipient')) {
          setFieldErrors({ memoRecipient: String(err?.message || 'Invalid recipient') });
        }
        setError(err?.message || 'Failed to create');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRichImageUpload = async (file: File): Promise<string | null> => {
    const res = await memos.uploadMedia([file]);
    const raw = res.data?.mediaUrls?.[0];
    if (!raw) return null;
    if (raw.startsWith('http') || raw.startsWith('data:')) return raw;
    const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
    return `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
  };

  const visibilityOptions = [
    { value: 'PUBLIC', label: 'Public', icon: Globe, desc: 'Anyone can see' },
    { value: 'ASSOCIATES_ONLY', label: 'Associates', icon: Users, desc: 'Only associates' },
    { value: 'PRIVATE', label: 'Private', icon: Lock, desc: 'Only you' },
  ];

  const isPostContent =
    contentType === 'post' || contentType === 'public_service' || contentType === 'adpost';
  const isVoteContent = contentType === 'primer' || contentType === 'draft' || contentType === 'proposition';
  const supportsTitle =
    contentType === 'primer' || contentType === 'draft' || contentType === 'proposition' || contentType === 'notification' || contentType === 'adpost';
  const supportsCategory = isVoteContent;
  const supportsVoteOptions = isVoteContent;
  const supportsTags = isVoteContent;
  const supportsVisibility = isPostContent || isVoteContent;
  const supportsAnonymous = contentType === 'post' || isVoteContent;
  const supportsMedia = isPostContent || isVoteContent || contentType === 'memo';
  const supportsMediaLinks = isPostContent || isVoteContent;
  const useRichEditor =
    contentType === 'post' ||
    contentType === 'primer' ||
    contentType === 'draft' ||
    contentType === 'adpost' ||
    contentType === 'public_service' ||
    (contentType === 'proposition' && isSuperuser);
  const contentPlaceholder =
    contentType === 'post'
      ? 'Share your thoughts...'
      : contentType === 'public_service'
        ? 'Share the public service update...'
        : contentType === 'adpost'
          ? 'Write your ad copy...'
          : contentType === 'notification'
            ? 'Write the notification message...'
            : contentType === 'memo'
              ? 'Write the memo...'
              : 'Explain what the community should vote on...';

  // Community mode: only allow community vote-system content.
  const typeOptions = communityParam ? [
    {
      value: 'primer' as ContentType,
      label: 'Community Primer',
      icon: Lightbulb,
      desc: 'Create a primer for this community only.',
    },
    {
      value: 'draft' as ContentType,
      label: 'Community Draft',
      icon: Lightbulb,
      desc: 'Propose an issue for the community to vote on.',
    },
  ] : isSuperuser
      ? [
        {
          value: 'public_service' as ContentType,
          label: 'Public Service',
          icon: Megaphone,
          desc: "Official updates from the Clerk's Office.",
        },
        {
          value: 'adpost' as ContentType,
          label: 'Ad Post',
          icon: BadgeDollarSign,
          desc: 'Create a sponsored ad (requires approval).',
        },
        {
          value: 'primer' as ContentType,
          label: 'Primer',
          icon: Lightbulb,
          desc: 'Create a primer to gather community input before creating a proposition.',
        },
        {
          value: 'proposition' as ContentType,
          label: 'Proposition',
          icon: ClipboardList,
          desc: 'Publish a proposition for voting.',
        },
        {
          value: 'notification' as ContentType,
          label: 'Notification',
          icon: Bell,
          desc: 'Send a notification to users.',
        },
        {
          value: 'memo' as ContentType,
          label: 'Memo',
          icon: MessageCircle,
          desc: 'Send a direct memo to a user.',
        },
      ]
    : [
        {
          value: 'post' as ContentType,
          label: 'Post',
          icon: PenSquare,
          desc: 'Share thoughts, updates, or media with your network.',
        },
        {
          value: 'adpost' as ContentType,
          label: 'Ad Post',
          icon: BadgeDollarSign,
          desc: 'Create a sponsored ad (requires approval).',
        },
        {
          value: 'draft' as ContentType,
          label: 'Draft',
          icon: Lightbulb,
          desc: 'Create a draft (same as a primer).',
        },
      ];

  const activeType = typeOptions.find((option) => option.value === contentType) ?? typeOptions[0];
  const mediaItemCount = mediaFiles.length + (supportsMediaLinks ? mediaLinks.length : 0);

  return (
    <div className="h-full overflow-y-auto py-4">
      <div className="max-w-2xl mx-auto">
        <Card className="p-8">
          {/* Community context banner */}
          {communityParam && (
            <div className="mb-6 px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-sm text-primary font-medium">
              Creating for this community. It will stay in the community vote system and appear in member home feeds only.
            </div>
          )}

          {/* Type selector — hidden in community mode (only one option) */}
          <div className={`grid grid-cols-2 md:grid-cols-3 gap-2 p-1 bg-muted/50 rounded-xl mb-8 ${communityParam ? 'hidden' : ''}`}>
            {typeOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    if (isEditingMode) return;
                    setContentType(option.value);
                  }}
                  disabled={isEditingMode}
                  className={clsx(
                    'flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition-all',
                    contentType === option.value
                      ? 'bg-card text-primary shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                    isEditingMode && 'opacity-60 cursor-not-allowed'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span className="font-medium">{option.label}</span>
                </button>
              );
            })}
          </div>

          {/* Type description */}
          <div className="mb-6 p-4 bg-primary/5 border border-primary/20 rounded-xl">
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">{activeType.label}:</strong> {activeType.desc}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm">
                <p>{error}</p>
                {Object.entries(fieldErrors).filter(([, msg]) => Boolean(msg)).length > 0 && (
                  <ul className="mt-2 list-disc pl-5 space-y-1">
                    {Object.entries(fieldErrors)
                      .filter(([, msg]) => Boolean(msg))
                      .map(([field, msg]) => (
                        <li key={field}>
                          <strong>{field}:</strong> {msg}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}

            {supportsTitle && (
              <Input
                label={contentType === 'notification' ? 'Notification title (optional)' : 'Title'}
                placeholder={
                  contentType === 'notification'
                    ? 'Optional headline for the notification...'
                    : 'Give your content a title...'
                }
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }}
                error={fieldErrors.title}
                required={contentType !== 'notification' && contentType !== 'adpost'}
              />
            )}

            {contentType === 'adpost' && (
              <Input
                label="Destination link (optional)"
                placeholder="https://your-site.com/landing-page"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            )}

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                {contentType === 'post' && "What's on your mind?"}
                {contentType === 'public_service' && 'Public service message'}
                {contentType === 'adpost' && 'Sponsored ad copy'}
                {(contentType === 'primer' || contentType === 'draft') && 'Content'}
                {contentType === 'proposition' && 'Proposition details'}
                {contentType === 'notification' && 'Notification body'}
                {contentType === 'memo' && 'Memo message'}
              </label>
              {useRichEditor ? (
                <RichTextEditor
                  value={richContent}
                  onChange={(payload) => {
                    setRichContent(JSON.stringify(payload));
                    setRichContentText(payload.text || '');
                    setFieldErrors((prev) => ({ ...prev, content: undefined }));
                  }}
                  onImageUpload={handleRichImageUpload}
                  placeholder={contentPlaceholder}
                />
              ) : (
                <textarea
                  placeholder={contentPlaceholder}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, content: undefined }));
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text/plain').trim();
                    const media = detectMedia(text);
                    if (media) {
                      e.preventDefault();
                      setPastedMedia(media);
                      if (!mediaLinks.includes(media.url)) {
                        setMediaLinks(prev => [...prev, media.url]);
                      }
                    }
                  }}
                  className={clsx(
                    'w-full min-h-[150px] bg-input border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all resize-none',
                    fieldErrors.content
                      ? 'border-destructive focus:border-destructive focus:ring-destructive/50'
                      : 'border-border focus:border-primary'
                  )}
                  required
                />
              )}
              {pastedMedia && !useRichEditor && (
                <MediaPastePreview
                  media={pastedMedia}
                  onRemove={() => {
                    setPastedMedia(null);
                    setMediaLinks(prev => prev.filter(u => u !== pastedMedia.url));
                  }}
                />
              )}
              {fieldErrors.content && <p className="mt-2 text-sm text-destructive">{fieldErrors.content}</p>}
            </div>

            {contentType === 'notification' && (
              <div className="space-y-3">
                <label className="block text-sm font-medium text-foreground">Recipients</label>
                <div className="flex flex-wrap gap-2">
                  {(['all', 'single', 'multiple'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setNotificationScope(mode)}
                      className={clsx(
                        'px-4 py-2 rounded-xl border-2 text-sm font-medium transition-all',
                        notificationScope === mode
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground hover:border-primary/50'
                      )}
                    >
                      {mode === 'all' ? 'All Users' : mode === 'single' ? 'Single User' : 'Multiple Users'}
                    </button>
                  ))}
                </div>
                {notificationScope !== 'all' && (
                  <Input
                    label={notificationScope === 'single' ? 'Recipient user ID' : 'Recipient user IDs'}
                    placeholder={
                      notificationScope === 'single'
                        ? 'Paste a user ID...'
                        : 'Paste user IDs separated by commas...'
                    }
                    value={notificationTargets}
                    onChange={(e) => {
                      setNotificationTargets(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, notificationTargets: undefined }));
                    }}
                    error={fieldErrors.notificationTargets}
                    required
                  />
                )}
              </div>
            )}

            {contentType === 'memo' && (
              <Input
                label="Recipient (user ID or username)"
                placeholder="Enter @username or user ID..."
                value={memoRecipient}
                onChange={(e) => {
                  setMemoRecipient(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, memoRecipient: undefined }));
                }}
                error={fieldErrors.memoRecipient}
                required
              />
            )}

            {supportsAnonymous && (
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
            )}

                        {/* Media Upload */}
            {supportsMedia && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {contentType === 'memo' ? 'Attachments (optional)' : 'Media (optional)'}
                </label>

                {mediaItemCount < 4 && (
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

                {supportsMediaLinks && (
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Media link (YouTube, Facebook, etc.)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        placeholder="https://www.youtube.com/watch?v=..."
                        value={mediaLinkInput}
                        onChange={(e) => {
                          setMediaLinkInput(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, mediaLinkInput: undefined }));
                        }}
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
                    {fieldErrors.mediaLinkInput && (
                      <p className="mt-2 text-sm text-destructive">{fieldErrors.mediaLinkInput}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {supportsCategory && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Category</label>
                <div className="relative">
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, category: undefined }));
                    }}
                    className={clsx(
                      'w-full bg-input border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all appearance-none cursor-pointer',
                      fieldErrors.category
                        ? 'border-destructive focus:border-destructive focus:ring-destructive/50'
                        : 'border-border focus:border-primary'
                    )}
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
                {fieldErrors.category && <p className="mt-2 text-sm text-destructive">{fieldErrors.category}</p>}
              </div>
            )}

            {supportsVoteOptions && (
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
                {fieldErrors.options && <p className="mt-2 text-sm text-destructive">{fieldErrors.options}</p>}
              </div>
            )}

            {supportsVoteOptions && (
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

            {(contentType === 'primer' || contentType === 'draft') && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-foreground">
                  Voting duration
                  <span className="ml-2 text-xs text-muted-foreground font-normal">
                    How long voting runs once this becomes a proposition
                  </span>
                </label>
                <select
                  value={votingPeriodDays}
                  onChange={e => setVotingPeriodDays(Number(e.target.value))}
                  className="w-full sm:w-auto bg-muted border border-border rounded-xl px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value={14}>2 weeks (14 days)</option>
                  <option value={21}>3 weeks (21 days)</option>
                  <option value={28}>4 weeks (28 days)</option>
                  <option value={42}>6 weeks (42 days)</option>
                  <option value={56}>8 weeks (56 days)</option>
                  <option value={84}>12 weeks (84 days)</option>
                </select>
              </div>
            )}

            {communityParam && (contentType === 'primer' || contentType === 'draft') && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-foreground">
                  Yays needed to become a proposition
                  <span className="ml-2 text-xs text-muted-foreground font-normal">
                    How many community yays auto-convert this draft
                  </span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={2}
                    max={500}
                    value={yayThreshold}
                    onChange={e => setYayThreshold(Math.max(2, Math.min(500, Number(e.target.value))))}
                    className="w-28 bg-muted border border-border rounded-xl px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <span className="text-xs text-muted-foreground">yays (min 2, max 500)</span>
                </div>
              </div>
            )}

            {supportsTags && (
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

            {supportsVisibility && (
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
            )}

            <div className="flex gap-4 pt-4">
              <Button type="button" variant="secondary" onClick={() => router.back()} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting} className="flex-1">
                {isEditingMode ? 'Save Changes' : (
                  <>
                    {contentType === 'post' && 'Post'}
                    {contentType === 'public_service' && 'Publish'}
                    {contentType === 'adpost' && 'Submit Ad'}
                    {contentType === 'primer' && 'Create Vote'}
                    {contentType === 'draft' && 'Create Draft'}
                    {contentType === 'proposition' && 'Publish Proposition'}
                    {contentType === 'notification' && 'Send Notification'}
                    {contentType === 'memo' && 'Send Memo'}
                  </>
                )}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}




