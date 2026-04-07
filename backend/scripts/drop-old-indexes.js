// MongoDB Shell Script to Drop Old Indexes
// Run this with: mongosh "your-connection-string" < drop-old-indexes.js

use thevote;

print("🧹 Dropping old indexes to allow fresh schema push...\n");

// Drop Yay indexes
print("Dropping Yay indexes...");
try {
  db.Yay.dropIndex("Yay_userId_postId_key");
  db.Yay.dropIndex("Yay_userId_primerId_key");
  db.Yay.dropIndex("Yay_userId_propositionId_key");
  db.Yay.dropIndex("Yay_userId_commentId_key");
  print("✅ Yay indexes dropped");
} catch (e) {
  print("ℹ️  Some Yay indexes may not exist (this is OK)");
}

// Drop Nay indexes
print("\nDropping Nay indexes...");
try {
  db.Nay.dropIndex("Nay_userId_postId_key");
  db.Nay.dropIndex("Nay_userId_primerId_key");
  db.Nay.dropIndex("Nay_userId_propositionId_key");
  db.Nay.dropIndex("Nay_userId_commentId_key");
  print("✅ Nay indexes dropped");
} catch (e) {
  print("ℹ️  Some Nay indexes may not exist (this is OK)");
}

// Drop Bookmark indexes
print("\nDropping Bookmark indexes...");
try {
  db.Bookmark.dropIndex("Bookmark_userId_postId_key");
  db.Bookmark.dropIndex("Bookmark_userId_primerId_key");
  db.Bookmark.dropIndex("Bookmark_userId_propositionId_key");
  print("✅ Bookmark indexes dropped");
} catch (e) {
  print("ℹ️  Some Bookmark indexes may not exist (this is OK)");
}

// Drop old Proposition index
print("\nDropping old Proposition index...");
try {
  db.Proposition.dropIndex("Proposition_primerId_key");
  print("✅ Old Proposition index dropped");
} catch (e) {
  print("ℹ️  Index may not exist (this is OK)");
}

print("\n✅ Done! Now run: npm run db:push");
