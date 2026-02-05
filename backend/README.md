# The Vote - Backend API (MongoDB)

A comprehensive backend for "The Vote" - a social media platform focused on voting and polling with features inspired by Facebook, Twitter, Instagram, and WhatsApp. Built with **Node.js**, **Express**, **Prisma**, and **MongoDB**.

## 🗳️ Features

### Core Voting System
- **Primers**: Pre-propositions that automatically convert to propositions when they reach 10 yays
- **Propositions**: Active voting items with customizable options and 14-day voting periods
- **Real-time vote updates**: Live vote counts via WebSocket
- **Poll Results**: Historical results with analytics

### Social Features
- **Associates**: Friend system (like Facebook friends)
- **Followers/Following**: Twitter-style following
- **Yays & Nays**: Like/dislike system
- **Comments**: Threaded discussions with replies
- **Shares**: Repost content

### Content Types
- **Posts**: Standard social media posts with media support
- **Primers**: Pre-propositions for community vetting
- **Propositions**: Formal voting items
- **Stories**: 24-hour ephemeral content (Instagram-like)

### Messaging
- **Direct Memos**: One-on-one conversations
- **Group Chats**: Multi-user memo threads with roles
- **Real-time delivery**: WebSocket-based instant memo delivery
- **Read receipts**: Memo delivery and read status

### Additional Features
- **Notifications**: Real-time push notifications
- **Search**: Full-text search across users, content, and hashtags
- **Hashtags & Trending**: Discover popular topics
- **Anonymous posting**: Privacy-focused content creation
- **Blocking & Reporting**: User safety features

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- MongoDB 6+ (local or MongoDB Atlas)
- Redis 6+

### Installation

```bash
# Clone and install
cd the-vote-backend
npm install

# Set up environment
cp .env.example .env
# Edit .env with your MongoDB connection string

# Generate Prisma client
npx prisma generate

# Push schema to MongoDB
npx prisma db push

# IMPORTANT: Set up sparse unique indexes (required for MongoDB)
npm run db:setup-indexes

# Seed database (optional)
npm run db:seed

# Start development server
npm run dev
```

### Environment Variables

```env
# Required - MongoDB Connection
DATABASE_URL="mongodb+srv://username:password@cluster.mongodb.net/thevote?retryWrites=true&w=majority"
# For local MongoDB:
# DATABASE_URL="mongodb://localhost:27017/thevote"

JWT_SECRET="your-secret-key"
JWT_REFRESH_SECRET="your-refresh-secret"

# Optional
REDIS_URL="redis://localhost:6379"
FRONTEND_URL="http://localhost:3000"
CLOUDINARY_CLOUD_NAME="your-cloud"
```

### Docker Setup (MongoDB + Redis)

```bash
# Start MongoDB and Redis
docker-compose up -d

# Use this connection string
DATABASE_URL="mongodb://root:password@localhost:27017/thevote?authSource=admin"
```

## 🧪 Test Credentials

After running the seed (`npm run db:seed`), you can login with:

```
Email: mario@thevote.app
Password: Password123!
```

Other test users: ghada@thevote.app, danny@thevote.app, tasha@thevote.app, eric@thevote.app, amel@thevote.app (all use same password)

## 📚 API Documentation

### Authentication

```
POST /api/v1/auth/register    - Create new account
POST /api/v1/auth/login       - Login
POST /api/v1/auth/refresh     - Refresh access token
POST /api/v1/auth/logout      - Logout
GET  /api/v1/auth/me          - Get current user
```

### Users

```
GET    /api/v1/users/:id              - Get user profile
PATCH  /api/v1/users/profile          - Update profile
POST   /api/v1/users/:id/follow       - Follow user
DELETE /api/v1/users/:id/follow       - Unfollow user
POST   /api/v1/users/:id/associate    - Send associate request
POST   /api/v1/users/:id/block        - Block user
```

### Posts

```
POST   /api/v1/posts           - Create post
GET    /api/v1/posts/:id       - Get post
PATCH  /api/v1/posts/:id       - Update post
DELETE /api/v1/posts/:id       - Delete post
POST   /api/v1/posts/:id/yay   - Yay post
POST   /api/v1/posts/:id/nay   - Nay post
```

### Primers

```
POST   /api/v1/primers         - Create primer
GET    /api/v1/primers/:id     - Get primer
GET    /api/v1/primers         - List primers
POST   /api/v1/primers/:id/yay - Yay primer (may trigger conversion!)
```

### Propositions

```
POST   /api/v1/propositions              - Create proposition
GET    /api/v1/propositions/:id          - Get proposition
GET    /api/v1/propositions              - List propositions
GET    /api/v1/propositions/status/active   - Active voting
GET    /api/v1/propositions/status/results  - Closed with results
POST   /api/v1/propositions/:id/vote     - Cast vote
```

### Messaging

```
GET  /api/v1/memos/conversations              - List conversations
POST /api/v1/memos/conversations/:userId      - Start conversation
GET  /api/v1/memos/conversations/:id/memos - Get memos
POST /api/v1/memos/conversations/:id/memos - Send memo
POST /api/v1/memos/media                   - Upload memo media
POST /api/v1/memos/:id/read                 - Mark memo as read
DELETE /api/v1/memos/:id                    - Delete memo
POST /api/v1/memos/groups                     - Create group
```

### Feed

```
GET /api/v1/feed/home              - Home feed (following)
GET /api/v1/feed/explore           - Discover content
GET /api/v1/feed/category/:cat     - Category feed
GET /api/v1/feed/hashtag/:tag      - Hashtag feed
GET /api/v1/feed/trending/hashtags - Trending topics
```

### Stories

```
POST   /api/v1/stories           - Create story
GET    /api/v1/stories/feed      - Get stories from following
POST   /api/v1/stories/:id/view  - View story
DELETE /api/v1/stories/:id       - Delete story
```

### Notifications

```
GET  /api/v1/notifications           - List notifications
POST /api/v1/notifications/:id/read  - Mark as read
POST /api/v1/notifications/read-all  - Mark all as read
```

### Search

```
GET /api/v1/search?q=query&type=all  - Global search
GET /api/v1/search/autocomplete?q=   - Autocomplete
```

## 🔌 WebSocket Events

### Connection
```javascript
const socket = io('http://localhost:3001', {
  auth: { token: 'your-jwt-token' }
});
```

### Events

```javascript
// Join rooms
socket.emit('join:conversation', conversationId);
socket.emit('join:proposition', propositionId);

// Listen for updates
socket.on('memo:new', (memo) => { /* new memo */ });
socket.on('memo:read', (data) => { /* memo read receipt */ });
socket.on('vote:new', (data) => { /* vote update */ });
socket.on('notification:new', (notification) => { /* new notification */ });
socket.on('primer:converted', (data) => { /* primer became proposition */ });
socket.on('user:online', (userId) => { /* user came online */ });

// Typing indicators
socket.emit('typing:start', { conversationId });
socket.emit('typing:stop', { conversationId });
```

## 📁 Project Structure

```
src/
├── config/          # Configuration files
│   ├── database.ts  # Prisma client
│   ├── redis.ts     # Redis client
│   └── index.ts     # Environment config
├── middleware/      # Express middleware
│   ├── auth.ts      # JWT authentication
│   ├── validation.ts # Request validation
│   └── errorHandler.ts
├── routes/          # API routes
├── services/        # Business logic
├── types/           # TypeScript types
├── utils/           # Helper functions
│   ├── helpers.ts   # Utility functions
│   └── cron.ts      # Scheduled jobs
└── index.ts         # Entry point
```

## 🔄 Primer to Proposition Flow

1. User creates a Primer with a proposal
2. Other users can Yay or Nay the primer
3. When a primer reaches 10 yays:
   - Automatically converts to a Proposition
   - 14-day voting period begins
   - All supporters are notified
   - Default options: Yes, No, Unsure
4. After voting period ends:
   - Results are calculated
   - All voters are notified
   - Proposition is closed

## 🔒 Security

- JWT-based authentication with refresh tokens
- Password hashing with bcrypt
- Rate limiting on API endpoints
- Input validation with Zod
- CORS configuration
- Helmet security headers

## 📊 Database Schema Highlights

- **User**: Full profile with privacy settings
- **Associate**: Facebook-style friend relationships
- **Follow**: Twitter-style following
- **Post/Primer/Proposition**: Content types
- **Vote/VoteOption**: Voting system
- **Yay/Nay**: Engagement metrics
- **Memo/Conversation/Group**: Messaging
- **Story**: Ephemeral content
- **Notification**: Real-time alerts

## 🛠️ Development

```bash
# Run development server
npm run dev

# Generate Prisma client
npm run db:generate

# Push schema changes
npm run db:push

# Create migration
npm run db:migrate

# Seed database
npm run db:seed

# Build for production
npm run build

# Start production server
npm start
```

## 🔧 Troubleshooting

### MongoDB Duplicate Key Error on `convertedToPropositionId`

If you see this error during `db:push`:
```
E11000 duplicate key error collection: thevote.Primer index: Primer_convertedToPropositionId_key dup key: { convertedToPropositionId: null }
```

**Quick Fix:**
```bash
npm run db:setup-indexes
```

This creates a sparse unique index that allows multiple `null` values. See `MONGODB_FIX.md` for detailed explanation and alternative solutions.

### Connection Issues

- **MongoDB Atlas**: Ensure your IP is whitelisted and credentials are correct
- **Local MongoDB**: Check that MongoDB is running (`mongod` or Docker container)
- **Redis**: Verify Redis is accessible at the configured URL

### Port Already in Use

If port 3001 is already in use:
```bash
# Change PORT in .env file
PORT=3002
```

## 📄 License

MIT © The Vote Team
