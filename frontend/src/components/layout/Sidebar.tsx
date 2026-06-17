'use client';

import Link from 'next/link';
import { Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useEffect, useState } from 'react';
import { users, type User } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export function Sidebar() {
  const { isAuthenticated } = useAuthStore();
  const [suggested, setSuggested] = useState<User[]>([]);

  useEffect(() => {
    // Fetch suggested users if authenticated
    if (isAuthenticated) {
      users.getSuggested(3).then((res) => {
        setSuggested(res.data);
      }).catch(() => {});
    }
  }, [isAuthenticated]);

  return (
    <aside className="hidden lg:block w-80 space-y-6">
      {/* Suggested Users */}
      {isAuthenticated && suggested.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Who to Follow</h3>
          </div>
          <div className="space-y-4">
            {suggested.map((user) => (
              <Link
                key={user.id}
                href={`/profile/${user.username}`}
                className="flex items-center gap-3 p-2 -mx-2 rounded-lg hover:bg-muted transition-all"
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold"
                  style={{ background: 'linear-gradient(135deg, #DBFFE7 0%, #309113 100%)' }}
                >
                  {user.displayName.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{user.displayName}</p>
                  <p className="text-sm text-muted-foreground truncate">@{user.username}</p>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Footer Links */}
      <div className="text-xs text-muted-foreground space-x-3">
        <Link href="/about" className="hover:text-muted-foreground">About</Link>
        <Link href="/transparency" className="hover:text-muted-foreground">Privacy</Link>
        <Link href="/transparency" className="hover:text-muted-foreground">Terms</Link>
        <span>© 2024 Iswi-Linc</span>
      </div>
    </aside>
  );
}
