# The Vote - Frontend

A modern Next.js frontend for The Vote social voting platform.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- The Vote Backend running (see backend README)

### Installation

```bash
# Install dependencies
npm install

# Set up environment
cp .env.local.example .env.local
# Edit .env.local with your backend URL

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

### Environment Variables

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

## 🎨 Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS
- **State Management**: Zustand
- **Animations**: Framer Motion
- **Icons**: Lucide React
- **Real-time**: Socket.IO Client

## 📁 Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── auth/              # Login, Register pages
│   │   ├── login/
│   │   └── register/
│   ├── feed/              # Main feed & explore
│   │   ├── explore/
│   │   └── hashtag/[tag]/
│   ├── create/            # Create post/primer/proposition
│   ├── posts/[id]/        # Post detail with comments
│   ├── primers/           # Primers listing & detail
│   │   └── [id]/
│   ├── propositions/      # Voting page & detail
│   │   └── [id]/
│   ├── memos/          # Direct memos
│   ├── notifications/     # Notifications center
│   ├── profile/[username] # User profiles
│   ├── settings/          # User settings
│   └── search/            # Global search
├── components/
│   ├── ui/                # Reusable UI components
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Card.tsx
│   │   └── Avatar.tsx
│   ├── layout/            # Layout components
│   │   ├── Navbar.tsx
│   │   ├── Sidebar.tsx
│   │   └── MainLayout.tsx
│   └── feed/              # Feed-specific components
│       ├── PostCard.tsx
│       ├── PrimerCard.tsx
│       ├── PropositionCard.tsx
│       └── FeedItem.tsx
├── lib/
│   └── api.ts             # API client with all endpoints
├── store/
│   └── auth.ts            # Zustand auth store
└── hooks/                 # Custom React hooks
```

## 🎯 Features

### ✅ All Features Implemented

**Authentication**
- User registration with validation
- Login with remember me
- Auto token refresh
- Logout

**Feed System**
- Home feed (personalized for logged-in users)
- Explore feed (public content)
- Hashtag feeds
- Infinite scroll pagination

**Content Creation**
- Create posts, primers, and propositions
- Category and tag selection
- Visibility settings (Public/Associates/Private)
- Custom vote options for propositions

**Posts**
- View post details
- Yay/Nay reactions
- Comments with nested replies
- Bookmark posts
- Share functionality

**Primers**
- Browse primers by category
- Yay to support (10 yays = becomes proposition)
- Progress bar showing conversion progress
- Real-time conversion notification

**Propositions (Voting)**
- Active voting view
- Past results view
- Cast votes on options
- Live vote percentage updates
- Winner highlighting for closed propositions

**User Profiles**
- View user profiles
- Follow/unfollow users
- See posts, primers, propositions tabs
- Profile stats (followers, following, etc.)

**Direct Messaging**
- Conversation list
- Real-time chat interface
- Memo timestamps
- Read receipts

**Notifications**
- Notification center
- Mark as read
- Filter unread
- Delete notifications
- Different notification types (yay, comment, follow, etc.)

**Search**
- Global search across all content
- Filter by type (users, posts, primers, propositions, hashtags)
- Recent searches
- Trending topics

**Settings**
- Edit profile (display name, bio, location, website)
- Change password
- Notification preferences
- Privacy settings
- Account deletion

## 🎨 Design System

### Colors
- **Vote Green**: `#22c55e` - Primary brand color
- **Yay Amber**: `#f59e0b` - Likes/positive
- **Nay Slate**: `#64748b` - Dislikes/neutral
- **Dark Theme**: `#020617` to `#0f172a`

### Typography
- **Display**: Space Grotesk - Headlines
- **Body**: Outfit - General text
- **Mono**: JetBrains Mono - Code

## 📱 Pages

| Route | Description |
|-------|-------------|
| `/` | Redirects to feed |
| `/feed` | Home feed (personalized) |
| `/feed/explore` | Explore public content |
| `/feed/hashtag/[tag]` | Hashtag feed |
| `/create` | Create content |
| `/posts/[id]` | Post detail |
| `/primers` | Browse primers |
| `/primers/[id]` | Primer detail |
| `/propositions` | Active & past votes |
| `/propositions/[id]` | Proposition detail |
| `/memos` | Direct memos |
| `/notifications` | Notifications |
| `/profile/[username]` | User profile |
| `/settings` | User settings |
| `/search` | Global search |
| `/auth/login` | Sign in |
| `/auth/register` | Sign up |

## 🔧 Development

```bash
# Development
npm run dev

# Build
npm run build

# Production
npm start

# Lint
npm run lint
```

## 🧪 Test Credentials

```
Email: mario@thevote.app
Password: Password123!
```

## 📄 License

MIT © The Vote Team
