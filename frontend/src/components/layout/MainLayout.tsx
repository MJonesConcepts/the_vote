'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { useAuthStore } from '@/store/auth';

interface MainLayoutProps {
  children: React.ReactNode;
  showSidebar?: boolean;
}

export function MainLayout({ children, showSidebar = true }: MainLayoutProps) {
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, checkAuth } = useAuthStore();
  const [activeNav, setActiveNav] = useState('home');

  // Check auth on mount
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Update active nav based on pathname
  useEffect(() => {
    if (pathname.startsWith('/feed/explore')) {
      setActiveNav('explore');
    } else if (pathname.startsWith('/feed')) {
      setActiveNav('home');
    } else if (pathname.startsWith('/ballot-box')) {
      setActiveNav('ballot-box');
    } else if (pathname.startsWith('/search')) {
      setActiveNav('search');
    } else if (pathname.startsWith('/primers')) {
      setActiveNav('primers');
    } else if (pathname.startsWith('/drafts')) {
      setActiveNav('drafts');
    } else if (pathname.startsWith('/propositions')) {
      setActiveNav('propositions');
    } else if (pathname.startsWith('/memos')) {
      setActiveNav('memos');
    } else if (pathname.startsWith('/notifications')) {
      setActiveNav('notifications');
    } else if (pathname.startsWith('/profile')) {
      setActiveNav('profile');
    } else if (pathname.startsWith('/settings')) {
      setActiveNav('settings');
    } else if (pathname.startsWith('/create')) {
      setActiveNav('create');
    } else if (pathname.startsWith('/posts')) {
      setActiveNav('home');
    }
  }, [pathname]);

  const currentUser = {
    id: user?.id || 'guest',
    name: user?.displayName || 'Guest User',
    username: user?.username ? `@${user.username}` : '@guest',
    avatar: user?.avatar || '',
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/80 animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const isMemosPage = pathname.startsWith('/memos');

  return (
    <div className="flex flex-col w-full min-h-screen overflow-hidden">
      <main className="flex-1 flex justify-center overflow-hidden px-4 py-2 w-full">
        <div
          className={`flex gap-4 overflow-hidden w-full ${isMemosPage ? '' : 'max-w-[1400px]'}`}
        >
          {/* Left Sidebar - Always visible on lg+ screens */}
          <LeftSidebar
            user={currentUser}
            activeNav={activeNav}
            onNavChange={setActiveNav}
          />

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0">
            <div className="h-full overflow-y-auto scrollbar-hide">
              {children}
            </div>
          </div>

          {/* Right Sidebar - Optional */}
          {showSidebar && <RightSidebar />}
        </div>
      </main>
    </div>
  );
}
