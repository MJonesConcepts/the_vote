'use client';

import { useEffect, useState } from 'react';
import { playlists, type Playlist } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import TheFloorView from '../TheFloorView';
import CreatePlaylistView from './CreatePlaylistView';

export default function PlaylistsPage() {
  const { isAuthenticated } = useAuthStore();
  const [items, setItems] = useState<Playlist[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!isAuthenticated) {
        setItems([]);
        return;
      }
      try {
        setIsLoading(true);
        const res = await playlists.listMine();
        setItems(res.data ?? []);
      } catch {
        setItems([]);
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [isAuthenticated]);

  if (!isMounted) {
    return <div className="min-h-screen bg-[#0c1412]" />;
  }

  if (isAuthenticated && !isLoading && items.length === 0) {
    return <CreatePlaylistView />;
  }

  return <TheFloorView mode="playlists" />;
}
