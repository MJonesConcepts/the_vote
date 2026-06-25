# Primer To Proposition Architecture Update

## Current State

Primers are no longer treated as records that become propositions in place. The current model creates a separate proposition from a primer, then archives the source primer.

This document supersedes older database-era notes. The backend now uses PostgreSQL through Prisma.

## Data Model

Primer:

```prisma
model Primer {
  id           String
  status       String    @default("ACTIVE")
  isArchived   Boolean   @default(false)
  archivedAt   DateTime?
  propositions Proposition[]
}
```

Proposition:

```prisma
model Proposition {
  id              String
  propositionCode String?
  primerId        String?
  primer          Primer?
}
```

Counter:

```prisma
model PropositionCounter {
  id         String
  lastNumber Int
  updatedAt  DateTime
}
```

`Proposition.primerId` is intentionally nullable and not unique. A proposition can reference the primer it came from, and the primer can remain as historical context.

## Flow

1. A primer starts as `ACTIVE`.
2. Users yay or nay the primer.
3. When the yay threshold is reached, the service:
   - generates a proposition code,
   - creates a proposition with `primerId`,
   - archives the primer with `status: "ARCHIVED"`,
   - sends notifications,
   - emits the legacy Socket.IO event used by the frontend.
4. Active feeds hide archived primers.
5. Direct primer links can still show the archived source.

## Proposition Codes

- `CP#0000001`: standard primer-created proposition
- `MP#0000001`: community-scoped proposition
- `AP#0000001`: direct proposition path

Counters are updated transactionally in PostgreSQL through Prisma.

## Naming Note

Some code still uses compatibility names such as `converted`, `convertToProposition`, `PRIMER_CONVERTED`, and `primer:converted`. These names are API/event compatibility shims. They mean "a separate proposition was created from the primer, and the primer was archived."

Prefer "created from primer" in new docs and user-facing copy.

## Why This Shape

- Preserves the source primer for audit/history.
- Keeps propositions as first-class voting records.
- Avoids nullable unique-index problems from the old schema.
- Makes the origin of a proposition visible to users.
- Leaves room for future community-specific proposition flows.

## Fresh Local Setup

Use the normal PostgreSQL migration path:

```powershell
cd backend
npm run db:migrate
npm run db:generate
```

For local infrastructure, see `../LOCAL_DEVELOPMENT.md`.
