# Fix for Duplicate Key Errors on Yay/Nay/Bookmark

## The Problem

You're seeing this error:
```
E11000 duplicate key error collection: thevote.Yay index: Yay_userId_postId_key 
dup key: { userId: ObjectId('...'), postId: null }
```

This happens because:
1. Your database has existing Yay/Nay/Bookmark records with duplicate null values
2. Prisma is trying to create unique indexes on fields that include nulls
3. MongoDB unique indexes don't allow multiple null values by default

## Choose Your Fix (Pick ONE)

### ⚡ Option 1: Quick Clean Start (Recommended for Development)

If you're okay losing your test data:

```bash
# Connect to MongoDB and drop/recreate the collections
mongosh "your-mongodb-connection-string"
```

Then in the MongoDB shell:
```javascript
use thevote
db.Yay.drop()
db.Nay.drop()
db.Bookmark.drop()
db.Primer.drop()
db.Proposition.drop()
exit
```

Then:
```bash
npm run db:push
npm run db:generate
npm run db:seed  # Optional: add fresh test data
```

### 🔧 Option 2: Clean Duplicates (Keep Your Data)

Run the cleanup script to remove duplicate entries:

```bash
npm run db:cleanup
```

This will:
- Find all duplicate Yay/Nay/Bookmark records
- Keep one copy, delete the duplicates
- Preserve your data

Then:
```bash
npm run db:push
npm run db:generate
```

### 🛠️ Option 3: Drop Old Indexes Manually

Using MongoDB shell:

```bash
mongosh "your-connection-string" < scripts/drop-old-indexes.js
```

Or manually:
```bash
mongosh "your-connection-string"
```

```javascript
use thevote

// Drop the problematic indexes
db.Yay.dropIndex("Yay_userId_postId_key")
db.Yay.dropIndex("Yay_userId_primerId_key")
db.Yay.dropIndex("Yay_userId_propositionId_key")
db.Yay.dropIndex("Yay_userId_commentId_key")

db.Nay.dropIndex("Nay_userId_postId_key")
db.Nay.dropIndex("Nay_userId_primerId_key")
db.Nay.dropIndex("Nay_userId_propositionId_key")
db.Nay.dropIndex("Nay_userId_commentId_key")

db.Bookmark.dropIndex("Bookmark_userId_postId_key")
db.Bookmark.dropIndex("Bookmark_userId_primerId_key")
db.Bookmark.dropIndex("Bookmark_userId_propositionId_key")

exit
```

Then:
```bash
npm run db:push
npm run db:generate
```

### 🗄️ Option 4: Using MongoDB Compass (GUI)

1. Open MongoDB Compass
2. Connect to your database
3. For each collection (Yay, Nay, Bookmark):
   - Click on the collection
   - Go to "Indexes" tab
   - Delete indexes with names like:
     - `Yay_userId_postId_key`
     - `Yay_userId_primerId_key`
     - etc.
4. Run `npm run db:push`

## What Caused This?

The Yay/Nay/Bookmark models have unique constraints like:
```prisma
@@unique([userId, postId])
```

Where `postId` is optional (nullable). When you have multiple records with the same `userId` but `postId: null`, MongoDB sees them as duplicates.

## How to Prevent This

After the initial fix, the new schema will work correctly because:
1. Each Yay/Nay/Bookmark should only have ONE of postId/primerId/propositionId/commentId set
2. The unique constraints ensure users can't yay the same thing twice
3. Future records won't have this duplicate null issue

## Verify the Fix

After running your chosen fix, check that it worked:

```bash
npm run db:push
```

You should see:
```
✅ The database is now in sync with the Prisma schema
```

Then:
```bash
npm run db:generate
npm run dev
```

## Still Having Issues?

If you're still getting errors:

1. **Check your connection string**: Make sure `MONGO_URI` in `.env` is correct
2. **Check permissions**: Ensure your MongoDB user has permission to create indexes
3. **Try a fresh database**: Create a new database and update your connection string

## For Production Data

If you have important production data:

1. **Backup first**: 
   ```bash
   mongodump --uri="your-connection-string"
   ```

2. **Use Option 2** (cleanup script) to preserve data

3. **Test on a copy** before running on production

## Quick Reference

```bash
# Development (quick & clean)
mongosh "..." --eval "use thevote; db.Yay.drop(); db.Nay.drop(); db.Bookmark.drop()"
npm run db:push

# Keep data (cleanup duplicates)
npm run db:cleanup
npm run db:push

# Manual cleanup
mongosh "..." < scripts/drop-old-indexes.js
npm run db:push
```

Choose the option that fits your situation and you'll be up and running in minutes!
