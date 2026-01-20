'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow, differenceInDays, differenceInHours } from 'date-fns';
import { clsx } from 'clsx';
import { Clock, Users, CheckCircle2, MessageCircle } from 'lucide-react';

import { Avatar, Card } from '@/components/ui';
import { propositions, type Proposition, API_URL } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type VoteOption = NonNullable<Proposition['options']>[number];

interface PropositionCardProps {
  proposition: Proposition;
  compact?: boolean;
  onUpdate?: (proposition: Proposition) => void;
}

export function PropositionCard({ proposition, compact = false, onUpdate }: PropositionCardProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();

  const [localProp, setLocalProp] = useState<Proposition>(proposition);
  const [isVoting, setIsVoting] = useState(false);

  const getVotedOptionId = (p: Proposition) =>
    p.userVote?.optionId ?? p.userVoteOptionId ?? null;

  const [selectedOption, setSelectedOption] = useState<string | null>(getVotedOptionId(proposition));
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (proposition?.id !== localProp?.id) {
      setLocalProp(proposition);
      setSelectedOption(getVotedOptionId(proposition));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposition?.id]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      if (mountedRef.current) setToast(null);
    }, 3000);
  };

  const isActive = localProp.status === 'VOTING';

  const votedOptionId = getVotedOptionId(localProp);
  const hasVoted = !!localProp.hasVoted || !!votedOptionId || !!localProp.userVote;

  const createdAgo = useMemo(() => {
    const raw = (localProp as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localProp]);

  const { timeLeftLabel } = useMemo(() => {
    const raw = (localProp as any)?.votingEndsAt;
    const end = raw ? new Date(String(raw)) : null;

    if (!end || Number.isNaN(end.getTime())) {
      return { timeLeftLabel: 'Ending soon' };
    }

    const now = new Date();
    const dLeft = differenceInDays(end, now);
    const hLeft = differenceInHours(end, now);

    let label = 'Ending soon';
    if (dLeft > 0) label = `${dLeft} day${dLeft !== 1 ? 's' : ''} left`;
    else if (hLeft > 0) label = `${hLeft} hour${hLeft !== 1 ? 's' : ''} left`;

    return { timeLeftLabel: label };
  }, [localProp]);

  const getErrorMessage = (error: any) => {
    return (
      error?.message ||
      error?.data?.message ||
      error?.data?.error ||
      error?.error ||
      'Failed to vote'
    );
  };

  const handleVote = async (optionId: string) => {
    if (!isAuthenticated) {
      showToast('Please login to vote');
      window.setTimeout(() => {
        if (mountedRef.current) router.push('/auth/login');
      }, 1500);
      return;
    }

    if (isVoting || hasVoted || !isActive) return;
    setIsVoting(true);

    try {
      const response = await propositions.vote(localProp.id, optionId);

      const next: Proposition = {
        ...localProp,
        options: response.data.options,
        totalVotes: response.data.totalVotes,
        hasVoted: true,
        userVoteOptionId: optionId,
        // keep for backward compatibility if any code still checks it
        userVote: { optionId, isAnonymous: false } as any,
      };

      setLocalProp(next);
      setSelectedOption(optionId);
      onUpdate?.(next);
    } catch (error: any) {
      console.error('Failed to vote:', error);
      showToast(getErrorMessage(error));
    } finally {
      setIsVoting(false);
    }
  };

  const mediaUrls = localProp.mediaUrls ?? [];
  const firstMedia = mediaUrls[0];
  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc = firstMedia
    ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
      ? firstMedia
      : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
    : null;

  const getOptionColor = (_option: VoteOption, index: number) => {
    const colors = [
      'from-primary to-primary/80',
      'from-blue-500 to-blue-600',
      'from-amber-500 to-amber-600',
      'from-purple-500 to-purple-600',
      'from-rose-500 to-rose-600',
    ];
    return colors[index % colors.length];
  };

  const authorHref = localProp.isAnonymous ? null : `/profile/${localProp.author?.username || ''}`;
  const options: VoteOption[] = Array.isArray((localProp as any)?.options) ? (localProp as any).options : [];

  return (
    <Card className="animate-fade-in p-4 relative">
      {toast && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <div className="flex items-start justify-between mb-4">
        {authorHref ? (
          <Link href={authorHref} className="flex items-center gap-3">
            <Avatar
              src={localProp.author?.avatar}
              name={localProp.author?.displayName || 'User'}
              size="md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground hover:underline">
                  {localProp.author?.displayName || 'User'}
                </span>
                {localProp.author?.isVerified && <span className="text-primary">✓</span>}
              </div>
              <span className="text-sm text-muted-foreground">{createdAgo}</span>
            </div>
          </Link>
        ) : (
          <div className="flex items-center gap-3 cursor-default">
            <Avatar src={null} name="Anonymous" size="md" />
            <div>
              <div className="font-semibold text-foreground">Anonymous</div>
              <span className="text-sm text-muted-foreground">{createdAgo}</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          {isActive ? (
            <span className="badge bg-primary/10 text-primary border border-primary/30 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {timeLeftLabel}
            </span>
          ) : (
            <span className="badge bg-muted text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Closed
            </span>
          )}
        </div>
      </div>

      <Link href={`/propositions/${localProp.id}`}>
        <h3 className="text-lg font-semibold text-foreground mb-2 hover:text-primary transition-colors">
          {localProp.title}
        </h3>
        {!compact && (
          <p className="text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-2">
            {localProp.content}
          </p>
        )}
      </Link>

      {mediaSrc && (
        <div className="relative mb-4 rounded-xl overflow-hidden">
          <img src={mediaSrc} alt="Proposition media" className="w-full max-h-60 object-cover" />

          {localProp.propositionCode && (
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <span
                className="w-[90%] text-center text-primary font-black tracking-widest uppercase drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] select-none"
                style={{ fontSize: 'clamp(2rem, 6vw, 6rem)', lineHeight: '1.1' }}
              >
                {localProp.propositionCode}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3 mb-4">
        {(options ?? []).map((option, index) => {
          const isSelected = (selectedOption ?? votedOptionId) === option.id;
          const showResults = hasVoted || !isActive;

          return (
            <button
              key={option.id}
              onClick={() => !hasVoted && isActive && handleVote(option.id)}
              disabled={!isAuthenticated || isVoting || hasVoted || !isActive}
              className={clsx(
                'w-full relative overflow-hidden rounded-xl transition-all duration-300',
                'border-2',
                isSelected
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-border/80 bg-muted/30',
                !hasVoted && isActive && isAuthenticated && 'hover:bg-muted/50 cursor-pointer',
                (hasVoted || !isActive || !isAuthenticated) && 'cursor-default'
              )}
            >
              {showResults && (
                <div
                  className={clsx(
                    'absolute left-0 top-0 bottom-0 bg-gradient-to-r opacity-20 transition-all duration-500',
                    getOptionColor(option, index)
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, option.percentage || 0))}%` }}
                />
              )}

              <div className="relative flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  {isSelected && <CheckCircle2 className="w-5 h-5 text-primary" />}
                  <span className={clsx('font-medium', isSelected ? 'text-primary' : 'text-foreground')}>
                    {option.text}
                  </span>
                </div>

                {showResults && (
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      {option.voteCount} vote{option.voteCount !== 1 ? 's' : ''}
                    </span>
                    <span className={clsx('font-semibold', isSelected ? 'text-primary' : 'text-foreground')}>
                      {(option.percentage ?? 0).toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-border">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Users className="w-4 h-4" />
            <span className="text-sm">{localProp.totalVotes} votes</span>
          </div>

          <Link
            href={`/propositions/${localProp.id}`}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="text-sm">{localProp.commentCount}</span>
          </Link>
        </div>

        {!hasVoted && isActive && isAuthenticated && (
          <span className="text-sm text-primary">Click an option to vote</span>
        )}
        {hasVoted && (
          <span className="text-sm text-primary flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" />
            Voted
          </span>
        )}
      </div>
    </Card>
  );
}
