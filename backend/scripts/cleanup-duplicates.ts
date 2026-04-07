/**
 * Database Cleanup Script
 * 
 * This script removes duplicate entries in Yay, Nay, and Bookmark collections
 * that have null values causing unique index conflicts.
 * 
 * Run this BEFORE db:push to clean up the data.
 */

import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

async function cleanupDuplicates() {
  const mongoUri = process.env.MONGO_URI;
  
  if (!mongoUri) {
    console.error('❌ MONGO_URI not found in environment variables');
    process.exit(1);
  }

  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    console.log('✅ Connected to MongoDB\n');

    const db = client.db();

    // Clean up Yay collection
    console.log('🧹 Cleaning Yay collection...');
    const yayDuplicates = await db.collection('Yay').aggregate([
      {
        $match: {
          $or: [
            { postId: null },
            { primerId: null },
            { propositionId: null },
            { commentId: null }
          ]
        }
      },
      {
        $group: {
          _id: {
            userId: '$userId',
            postId: '$postId',
            primerId: '$primerId',
            propositionId: '$propositionId',
            commentId: '$commentId'
          },
          ids: { $push: '$_id' },
          count: { $sum: 1 }
        }
      },
      {
        $match: { count: { $gt: 1 } }
      }
    ]).toArray();

    for (const dup of yayDuplicates) {
      // Keep the first, delete the rest
      const toDelete = dup.ids.slice(1);
      await db.collection('Yay').deleteMany({
        _id: { $in: toDelete }
      });
      console.log(`  - Removed ${toDelete.length} duplicate Yay records`);
    }

    // Clean up Nay collection
    console.log('🧹 Cleaning Nay collection...');
    const nayDuplicates = await db.collection('Nay').aggregate([
      {
        $match: {
          $or: [
            { postId: null },
            { primerId: null },
            { propositionId: null },
            { commentId: null }
          ]
        }
      },
      {
        $group: {
          _id: {
            userId: '$userId',
            postId: '$postId',
            primerId: '$primerId',
            propositionId: '$propositionId',
            commentId: '$commentId'
          },
          ids: { $push: '$_id' },
          count: { $sum: 1 }
        }
      },
      {
        $match: { count: { $gt: 1 } }
      }
    ]).toArray();

    for (const dup of nayDuplicates) {
      const toDelete = dup.ids.slice(1);
      await db.collection('Nay').deleteMany({
        _id: { $in: toDelete }
      });
      console.log(`  - Removed ${toDelete.length} duplicate Nay records`);
    }

    // Clean up Bookmark collection
    console.log('🧹 Cleaning Bookmark collection...');
    const bookmarkDuplicates = await db.collection('Bookmark').aggregate([
      {
        $match: {
          $or: [
            { postId: null },
            { primerId: null },
            { propositionId: null }
          ]
        }
      },
      {
        $group: {
          _id: {
            userId: '$userId',
            postId: '$postId',
            primerId: '$primerId',
            propositionId: '$propositionId'
          },
          ids: { $push: '$_id' },
          count: { $sum: 1 }
        }
      },
      {
        $match: { count: { $gt: 1 } }
      }
    ]).toArray();

    for (const dup of bookmarkDuplicates) {
      const toDelete = dup.ids.slice(1);
      await db.collection('Bookmark').deleteMany({
        _id: { $in: toDelete }
      });
      console.log(`  - Removed ${toDelete.length} duplicate Bookmark records`);
    }

    console.log('\n✅ Cleanup completed successfully!');
    console.log('\nNow you can run: npm run db:push');

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

cleanupDuplicates();
