# Primer to Proposition Architecture Update

## Summary of Changes

We've updated the architecture from **converting** primers to propositions to **creating** propositions from primers. This is a significant improvement that solves multiple problems and provides better data integrity.

## What Changed?

### Old Architecture (Conversion Model)
```
Primer (10+ yays) → CONVERTS INTO → Proposition
- Primer gets status "CONVERTED"
- Primer links to proposition via convertedToPropositionId
- Problem: unique constraint on nullable field caused MongoDB errors
```

### New Architecture (Creation Model)
```
Primer (10+ yays) → CREATES → Proposition
- Primer gets ARCHIVED (still exists in database)
- Proposition gets unique code: CP#0000001
- Proposition references primer via primerId
- Both remain in database for historical tracking
```

## Key Benefits

### 1. **Solves MongoDB Duplicate Key Error**
- ✅ No more unique constraint on nullable `convertedToPropositionId`
- ✅ Clean data model without problematic indexes
- ✅ No need for sparse indexes or workarounds

### 2. **Better Data Integrity**
- ✅ Historical record preserved for both primer and proposition
- ✅ Complete audit trail from idea to vote
- ✅ Can track which primer created which proposition

### 3. **Improved User Experience**
- ✅ Users can see "This proposition was created from Primer by @username"
- ✅ Transparency in the democratic process
- ✅ Clear journey from community suggestion to active vote

### 4. **Analytics & Insights**
- ✅ Track primer→proposition conversion rates
- ✅ Identify most popular primers
- ✅ Analyze what types of content get promoted

### 5. **Flexibility**
- ✅ Could allow one primer to create multiple propositions (future feature)
- ✅ Can implement primer versioning/iterations
- ✅ Better foundation for future features

## Database Schema Changes

### Primer Model
```prisma
model Primer {
  // REMOVED:
  // convertedToPropositionId String? @unique @db.ObjectId
  // convertedAt DateTime?
  // proposition Proposition? @relation("ConvertedPrimer")
  
  // ADDED:
  isArchived    Boolean      @default(false)
  archivedAt    DateTime?
  createdPropositions Proposition[] @relation("PrimerToProposition")
  
  // UPDATED:
  status PrimerStatus @default(ACTIVE)
  // Now: ACTIVE | ARCHIVED | EXPIRED | CLOSED
  // (CONVERTED removed)
}
```

### Proposition Model
```prisma
model Proposition {
  // ADDED:
  propositionCode String @unique  // "CP#0000001" for primer-created propositions
  
  // UPDATED:
  primerId String? @db.ObjectId  // No longer @unique
  primer   Primer? @relation("PrimerToProposition", fields: [primerId], references: [id])
}
```

### New Model: PropositionCounter
```prisma
model PropositionCounter {
  id         String   @id @default("proposition-counter")
  lastNumber Int      @default(0)
  updatedAt  DateTime @updatedAt
}
```

## Proposition Code Format

**Primer-created format**: `CP#0000001`

- **CP** = "Community Proposal" or "Created Proposal"
- **#** = Delimiter
- **0000001** = Sequential number (7 digits, zero-padded)
- Direct propositions use the `AP#0000001` format.
- Community draft propositions use the `MP#0000001` format and stay scoped to their community.

**Examples**:
- First primer-created proposition: `CP#0000001`
- Second primer-created proposition: `CP#0000002`
- Hundredth primer-created proposition: `CP#0000100`
- Ten thousandth primer-created proposition: `CP#0010000`

## API Changes

### Backend Services

#### primer.service.ts
```typescript
// OLD
private async convertToProposition(primer: any)

// NEW
private async generatePropositionCode(): Promise<string>
private async createPropositionFromPrimer(primer: any)
```

**Key Changes**:
- Generates unique proposition codes
- Archives primer instead of converting
- Creates new proposition with reference to primer
- Maintains complete historical record

#### proposition.service.ts
```typescript
// ADDED
private async generatePropositionCode(): Promise<string>

// UPDATED
async create(userId: string, data: CreatePropositionRequest)
// Now generates propositionCode automatically
```

#### feed.service.ts
```typescript
// UPDATED: All primer queries now filter out archived primers
where: {
  status: 'ACTIVE',
  isArchived: false,  // NEW
  // ...
}
```

### Frontend Types

#### lib/api.ts
```typescript
// Primer interface UPDATED
interface Primer {
  status: 'ACTIVE' | 'ARCHIVED' | 'EXPIRED' | 'CLOSED';  // 'CONVERTED' removed
  isArchived: boolean;  // NEW
  // convertedToPropositionId removed
}

// Proposition interface UPDATED
interface Proposition {
  propositionCode: string;  // NEW - "CP#0000001" from primers, "AP#0000001" direct
  primer?: Primer;  // Can reference source primer
  // ...
}
```

## Workflow

### When a Primer Gets 10 Yays:

**Old Flow**:
1. Check yay count >= threshold
2. Create proposition
3. Update primer: `status: 'CONVERTED'`, `convertedToPropositionId`
4. Send notifications

**New Flow**:
1. Check yay count >= threshold
2. Generate unique proposition code (e.g., `CP#0000001`)
3. Create proposition with code and primer reference
4. Archive primer: `status: 'ARCHIVED'`, `isArchived: true`
5. Send notifications with proposition code

### Feed Behavior

**Active Primers**: Shown in feeds
- `status: 'ACTIVE'`
- `isArchived: false`
- Can receive yays/nays/comments

**Archived Primers**: Hidden from feeds
- `status: 'ARCHIVED'`
- `isArchived: true`
- Can still be viewed via direct link
- Shows link to created proposition

**Propositions**: Always shown (when status is VOTING)
- Display proposition code prominently
- Can link back to source primer
- Users can see the origin story

## User-Facing Changes

### 1. Proposition Display
```
🗳️ Proposition CP#0000001
"Should we implement ranked-choice voting?"

📋 Created from Primer by @username
Created 2 hours ago • Ends in 13 days
```

### 2. Primer Archive State
```
📝 This primer has been archived
✅ Created Proposition CP#0000001
[View Proposition]
```

### 3. Notifications
```
🎉 Proposition Created!
Your primer "Should we implement ranked-choice voting?" 
has created proposition CP#0000001 and is now open for voting!
```

## Migration Guide

### For Existing Data

If you have existing data with the old schema:

1. **Update all existing propositions** to have proposition codes:
```sql
-- You'll need to write a migration script
```

2. **Update primers** with `CONVERTED` status:
```sql
UPDATE Primer 
SET status = 'ARCHIVED', 
    isArchived = true,
    archivedAt = convertedAt
WHERE status = 'CONVERTED'
```

3. **Clean up** the old fields:
```sql
-- The schema migration will handle removing convertedToPropositionId
```

### For Fresh Installation

Simply:
```bash
npm run db:push
npm run db:generate
```

The counter will start at 0 and increment with each new proposition.

## Testing Checklist

- [ ] Create a primer
- [ ] Give it 10 yays
- [ ] Verify proposition created with code CP#0000001
- [ ] Verify primer is archived
- [ ] Verify primer removed from feeds
- [ ] Verify proposition shows in feeds
- [ ] Verify proposition shows link to source primer
- [ ] Create another primer
- [ ] Verify next proposition gets CP#0000002
- [ ] Test direct proposition creation (should get AP#0000001-style code)

## Future Enhancements

With this architecture, we can now easily add:

1. **Primer Iterations**: Allow refined versions before proposition
2. **Multi-Proposition**: One primer could spawn multiple variations
3. **Proposition Templates**: Popular primers become templates
4. **Analytics Dashboard**: Track primer→proposition success rates
5. **Primer Leaderboard**: Most successful primers
6. **Historical Views**: "Journey from idea to decision"

## Questions & Answers

**Q: What happens to old primers with convertedToPropositionId?**
A: Run a migration to set them to ARCHIVED status. The relationship can be maintained through the primerId field on propositions.

**Q: Can users still view archived primers?**
A: Yes, via direct link. They just won't appear in feeds.

**Q: What if proposition code generation fails?**
A: The upsert operation is atomic. If it fails, the entire transaction rolls back and can be retried.

**Q: Can we change the code format?**
A: Yes, just update the `generatePropositionCode()` function. Examples:
- `PROP-0001`
- `VP#001`
- `2025-001`

**Q: Will this work with sharding/multiple servers?**
A: Yes, the MongoDB counter upsert is atomic. Even with multiple servers, you won't get duplicate codes.

## Summary

This architectural change represents a significant improvement:
- ✅ Fixes MongoDB duplicate key errors
- ✅ Better data model and relationships
- ✅ Improved user experience and transparency
- ✅ Better foundation for future features
- ✅ Cleaner, more maintainable code

The change from "conversion" to "creation" is more than semantic—it represents a better understanding of the primer→proposition relationship and sets up the platform for long-term success.
