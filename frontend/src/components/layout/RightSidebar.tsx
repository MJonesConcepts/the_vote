'use client';

import { Card } from '@/components/ui';
import Link from 'next/link';

const memos = [
  {
    id: 1,
    type: 'message',
    from: 'Carrie McTavish',
    avatar_img: '/users/Carrie_McTavish.png',
    text: 'Thoughts on my proposal?',
    time: '5m ago',
    unread: true,
  },
  {
    id: 2,
    type: 'message',
    from: "Clerk's Office",
    avatar_img: '/users/clerkbot.png',
    text: 'New guidelines posted',
    time: '1h ago',
    unread: true,
  },
  {
    id: 3,
    type: 'message',
    from: 'Danny Soto',
    avatar_img: '/users/Danny_Soto.png',
    text: 'Great vote on the poll!',
    time: '3h ago',
    unread: false,
  },
];

const associatesPosts = [
  { id: 1, author: 'Fatima Aladamah', user_img: '/users/Fatima_Aladamah.png', likes: 234 },
  { id: 2, author: 'Tanya Jeffries', user_img: '/users/Tanya_Jeffries.png', likes: 189 },
  { id: 3, author: 'Eric Ross', user_img: '/users/Eric_Ross.png', likes: 456 },
  { id: 4, author: 'Tasha Sanders', user_img: '/users/Tasha_Sanders.png', likes: 312 },
];

export function RightSidebar() {
  return (
    <aside className="hidden xl:flex xl:w-72 flex-shrink-0 h-full min-h-0 overflow-y-auto scrollbar-hide flex-col space-y-4">
      {/* Memos Card */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src='/nav/messaging_a.png' className="text-lg" />
          </div>
          <h3 className="font-semibold text-foreground">Memos</h3>
        </div>
        <div className="space-y-3">
          {memos.map((notif) => (
            <Link
              key={notif.id}
              href="/messages"
              className={`block p-3 rounded-lg text-sm transition-colors ${
                notif.unread
                  ? 'bg-primary/5 border-l-2 border-primary'
                  : 'bg-muted hover:bg-muted/80'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                  <img
                    src={notif.avatar_img}
                    alt={notif.from}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(notif.from)}&background=random`;
                    }}
                  />
                </div>
                <p className="font-medium text-foreground flex-1 truncate">{notif.from}</p>
                <p className="text-muted-foreground text-xs">{notif.time}</p>
              </div>
              <p className="text-muted-foreground text-xs mt-1 truncate">{notif.text}</p>
            </Link>
          ))}
        </div>
      </Card>

      {/* Associates' Posts Card */}
      <Card className="p-4">
        <h3 className="font-semibold text-foreground mb-4">Associates' Posts</h3>
        <div className="flex flex-col gap-2">
          {associatesPosts.map((post) => (
            <div
              key={post.id}
              className="rounded-md px-2 py-1 font-bold bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-between hover:shadow-lg transition-shadow cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden group-hover:scale-110 transition-transform">
                <img
                  src={post.user_img}
                  alt={post.author}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(post.author)}&background=random`;
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground text-center flex-1 truncate px-2">
                {post.author}
              </p>
              <p className="text-xs font-semibold text-primary">{post.likes} ❤️</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Sponsored Card */}
      <Card className="p-4 bg-gradient-to-br from-primary/10 to-accent/10 border-2 border-dashed border-primary/30">
        <h3 className="font-semibold text-foreground mb-3">Sponsored</h3>
        <div className="space-y-3">
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Discover amazing comicbooks and collectables @ Angry Note Comics
            </p>
          </div>
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Decentralized voting is the way to true democracy, The Vote is your first glimpse
            </p>
          </div>
        </div>
      </Card>
    </aside>
  );
}

export default RightSidebar;
