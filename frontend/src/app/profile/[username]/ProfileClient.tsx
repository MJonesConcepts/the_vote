'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { clsx } from 'clsx';
import {
  MapPin,
  Link as LinkIcon,
  Calendar,
  Settings,
  MoreHorizontal,
  CheckCircle2,
  Grid3X3,
  Lightbulb,
  Vote,
} from 'lucide-react';
import { format } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import { PostCard, PrimerCard, PropositionCard } from '@/components/feed';
import ShareDialog from '@/components/share/ShareDialog';
import {
  users,
  posts,
  primers,
  propositions,
  type UserProfile,
  type Post,
  type Primer,
  type Proposition,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type TabType = 'posts' | 'primers' | 'propositions';

export default function ProfileClient() {
  const params = useParams();
  const router = useRouter();
  const username = params.username as string;
  const { user: currentUser, isAuthenticated } = useAuthStore();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [postsFeed, setPostsFeed] = useState<Post[]>([]);
  const [primersFeed, setPrimersFeed] = useState<Primer[]>([]);
  const [propositionsFeed, setPropositionsFeed] = useState<Proposition[]>([]);
  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isBlockedLoading, setIsBlockedLoading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const postsPageRef = useRef(1);
  const primersPageRef = useRef(1);
  const propositionsPageRef = useRef(1);

  useEffect(() => {
    if (!username) return;

    const load = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const profileRes = await users.getByUsername(username);
        const userProfile = profileRes.data;
        setProfile(userProfile);

        if (!userProfile?.id) {
          setError('User not found');
          return;
        }

        const [postsRes, primersRes, propsRes] = await Promise.all([
          posts.getUserPosts(userProfile.id, 1, 12),
          primers.getFeed(1, 50),
          propositions.getFeed(1, 50),
        ]);

        setPostsFeed(postsRes?.data ?? []);
        setPrimersFeed(
          (primersRes?.data ?? []).filter((primer) => primer.author?.id === userProfile.id)
        );
        setPropositionsFeed(
          (propsRes?.data ?? []).filter((prop) => prop.author?.id === userProfile.id)
        );

        // Follow/block status endpoints are not available in this API client.
        // Default to false (UI still allows follow/block actions).
      } catch (err) {
        console.error('Failed to load profile:', err);
        setError('Unable to load profile.');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [username, currentUser?.id, isAuthenticated]);

  const handleFollow = async () => {
    if (!profile?.id || !isAuthenticated) return;
    if (isFollowLoading) return;
    setIsFollowLoading(true);
    try {
      if (isFollowing) {
        await users.unfollow(profile.id);
        setIsFollowing(false);
      } else {
        await users.follow(profile.id);
        setIsFollowing(true);
      }
    } catch (err) {
      console.error('Failed to update follow:', err);
    } finally {
      setIsFollowLoading(false);
    }
  };

  const handleBlock = async () => {
    if (!profile?.id || !isAuthenticated) return;
    if (isBlockedLoading) return;
    setIsBlockedLoading(true);
    try {
      if (isBlocked) {
        await users.unblock(profile.id);
        setIsBlocked(false);
      } else {
        await users.block(profile.id);
        setIsBlocked(true);
      }
    } catch (err) {
      console.error('Failed to update block:', err);
    } finally {
      setIsBlockedLoading(false);
    }
  };

  const isSelf = currentUser?.id && profile?.id && currentUser.id === profile.id;

  const joinedDate = profile?.createdAt ? format(new Date(profile.createdAt), 'MMMM yyyy') : '';

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <Avatar src={profile?.avatar} name={profile?.displayName || profile?.username || 'User'} size="xl" />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-foreground">
                  {profile?.displayName || profile?.username}
                </h1>
                {profile?.isVerified && (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                )}
              </div>
              {profile?.username && (
                <div className="text-muted-foreground">@{profile.username}</div>
              )}
              {profile?.bio && <p className="text-sm text-muted-foreground">{profile.bio}</p>}
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                {profile?.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-4 h-4" />
                    {profile.location}
                  </span>
                )}
                {profile?.website && (
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 hover:text-foreground"
                  >
                    <LinkIcon className="w-4 h-4" />
                    {profile.website}
                  </a>
                )}
                {joinedDate && (
                  <span className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Joined {joinedDate}
                  </span>
                )}
              </div>
            </div>
          </div>

          {!isSelf && isAuthenticated && (
            <div className="flex items-center gap-2">
              <Button
                variant={isFollowing ? 'secondary' : 'primary'}
                disabled={isFollowLoading}
                onClick={handleFollow}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </Button>
              <Button
                variant="outline"
                disabled={isBlockedLoading}
                onClick={handleBlock}
              >
                {isBlocked ? 'Unblock' : 'Block'}
              </Button>
              <Button variant="secondary" size="icon">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </div>
          )}

          {isSelf && (
            <Link href="/settings">
              <Button variant="secondary">
                <Settings className="w-4 h-4" />
                Edit Profile
              </Button>
            </Link>
          )}
        </div>
      </Card>

      <div className="flex items-center gap-2 border-b border-border">
        {(['posts', 'primers', 'propositions'] as TabType[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={clsx(
              'px-4 py-2 text-sm font-medium border-b-2 transition-colors',
              activeTab === tab
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {tab === 'posts' && (
              <span className="inline-flex items-center gap-2">
                <Grid3X3 className="w-4 h-4" />
                Posts
              </span>
            )}
            {tab === 'primers' && (
              <span className="inline-flex items-center gap-2">
                <Lightbulb className="w-4 h-4" />
                Primers
              </span>
            )}
            {tab === 'propositions' && (
              <span className="inline-flex items-center gap-2">
                <Vote className="w-4 h-4" />
                Propositions
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === 'posts' && (
        <div className="space-y-6">
          {postsFeed.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
          {!postsFeed.length && (
            <Card className="p-6 text-center text-muted-foreground">No posts yet.</Card>
          )}
        </div>
      )}

      {activeTab === 'primers' && (
        <div className="space-y-6">
          {primersFeed.map((primer) => (
            <PrimerCard key={primer.id} primer={primer} />
          ))}
          {!primersFeed.length && (
            <Card className="p-6 text-center text-muted-foreground">No primers yet.</Card>
          )}
        </div>
      )}

      {activeTab === 'propositions' && (
        <div className="space-y-6">
          {propositionsFeed.map((prop) => (
            <PropositionCard key={prop.id} proposition={prop} />
          ))}
          {!propositionsFeed.length && (
            <Card className="p-6 text-center text-muted-foreground">No propositions yet.</Card>
          )}
        </div>
      )}

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={`${profile?.displayName || profile?.username || 'User'} profile`}
        itemUrl={typeof window !== 'undefined' ? window.location.href : ''}
        enableExternal
        enableMemo
      />
    </div>
  );
}
