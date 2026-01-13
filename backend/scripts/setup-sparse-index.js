// MongoDB Shell Script to Create Sparse Unique Index
// Run this with: mongosh "your-connection-string" < setup-sparse-index.js

// Switch to your database
use thevote;

// Drop the old non-sparse unique index if it exists
print("Checking for existing indexes...");
try {
  db.Primer.dropIndex("Primer_convertedToPropositionId_key");
  print("✅ Dropped old unique index");
} catch (e) {
  print("ℹ️  Old index doesn't exist or already dropped");
}

// Create sparse unique index
print("Creating sparse unique index...");
db.Primer.createIndex(
  { convertedToPropositionId: 1 },
  { 
    unique: true, 
    sparse: true,
    name: "Primer_convertedToPropositionId_sparse_unique"
  }
);
print("✅ Sparse unique index created successfully!");

// Verify the index
print("\n📋 Current indexes on Primer collection:");
db.Primer.getIndexes().forEach(index => {
  print(`  - ${index.name}: ${JSON.stringify(index.key)} ${index.unique ? '(unique)' : ''} ${index.sparse ? '(sparse)' : ''}`);
});
