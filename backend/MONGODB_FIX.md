# MongoDB Duplicate Key Error - Fix Guide

## The Problem

You're getting this error:
```
E11000 duplicate key error collection: thevote.Primer index: Primer_convertedToPropositionId_key dup key: { convertedToPropositionId: null }
```

This happens because:
1. The `Primer` model has a `convertedToPropositionId` field that should be unique
2. MongoDB's default unique indexes only allow ONE `null` value
3. Your database has multiple Primer documents with `convertedToPropositionId: null`
4. Most primers won't be converted, so they legitimately have `null` values

## The Solution

We need a **sparse unique index** that:
- Allows multiple `null` values (for unconverted primers)
- Ensures uniqueness for non-null values (each proposition can only be converted from one primer)

## Quick Fix (Choose One Method)

### **Method 1: Using MongoDB Shell (Easiest)**

```bash
# Run this one-liner
mongosh "your-mongodb-connection-string" --eval "use thevote; db.Primer.dropIndex('Primer_convertedToPropositionId_key'); db.Primer.createIndex({convertedToPropositionId: 1}, {unique: true, sparse: true, name: 'Primer_convertedToPropositionId_sparse_unique'})"
```

OR run the provided script:

```bash
mongosh "your-mongodb-connection-string" < backend/scripts/setup-sparse-index.js
```

### **Method 2: Using Node.js Script**

```bash
cd backend
npm install mongodb  # if not already installed
npx tsx scripts/setup-sparse-indexes.ts
```

### **Method 3: Manual via MongoDB Compass**

1. Open MongoDB Compass
2. Connect to your database
3. Go to the `Primer` collection
4. Click on "Indexes" tab
5. Delete the index named `Primer_convertedToPropositionId_key`
6. Create new index:
   - Field: `convertedToPropositionId: 1`
   - Options: Check "Unique" and "Sparse"
   - Name: `Primer_convertedToPropositionId_sparse_unique`

### **Method 4: Clean Slate (Development Only)**

If you're in development and don't need your test data:

```bash
# Drop the entire database and start fresh
mongosh "your-mongodb-connection-string" --eval "use thevote; db.dropDatabase()"

# Then run
npm run db:push
npx tsx scripts/setup-sparse-indexes.ts
```

## After Fixing the Index

Once you've created the sparse unique index, run:

```bash
npm run db:push
npm run db:generate
```

This should now work without errors!

## Verify the Fix

Check that the sparse index exists:

```bash
mongosh "your-mongodb-connection-string" --eval "use thevote; db.Primer.getIndexes()"
```

You should see an index with `sparse: true` on `convertedToPropositionId`.

## Why This Happened

Prisma doesn't natively support sparse indexes in MongoDB schema files. The `@unique` attribute creates a standard unique index, which doesn't allow multiple null values in MongoDB. We had to:

1. Remove `@unique` from the Prisma schema
2. Manually create a sparse unique index in MongoDB
3. Prisma will continue to use this index for queries

## Prevention

This fix is already applied in the updated schema. For new deployments:

1. Run `npm run db:push`
2. Run `npx tsx scripts/setup-sparse-indexes.ts`

That's it! The sparse index will be created automatically.
