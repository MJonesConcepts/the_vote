/**
 * MongoDB Sparse Index Setup Script
 * 
 * This script creates a sparse unique index on Primer.convertedToPropositionId
 * A sparse index only includes documents where the indexed field exists and is not null,
 * allowing multiple documents with null values while ensuring uniqueness for non-null values.
 * 
 * Run this script after your initial db:push
 */

import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

async function setupSparseIndexes() {
  const mongoUri = process.env.MONGO_URI;
  
  if (!mongoUri) {
    console.error('❌ MONGO_URI not found in environment variables');
    process.exit(1);
  }

  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    console.log('✅ Connected to MongoDB');

    const db = client.db();
    
    // Create sparse unique index on Primer.convertedToPropositionId
    console.log('Creating sparse unique index on Primer.convertedToPropositionId...');
    await db.collection('Primer').createIndex(
      { convertedToPropositionId: 1 },
      { 
        unique: true, 
        sparse: true,
        name: 'Primer_convertedToPropositionId_sparse_unique'
      }
    );
    console.log('✅ Sparse unique index created successfully');

    // List all indexes on Primer collection
    const indexes = await db.collection('Primer').indexes();
    console.log('\n📋 Current indexes on Primer collection:');
    indexes.forEach(index => {
      console.log(`  - ${index.name}:`, JSON.stringify(index.key), 
        index.unique ? '(unique)' : '', 
        index.sparse ? '(sparse)' : '');
    });

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await client.close();
    console.log('\n✅ Database connection closed');
  }
}

setupSparseIndexes();
