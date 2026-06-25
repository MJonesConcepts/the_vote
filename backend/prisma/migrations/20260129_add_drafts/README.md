# Draft Migration Note

This directory is a historical placeholder from an earlier Prisma setup.

The current backend datasource is PostgreSQL, defined in `backend/prisma/schema.prisma`. Use the standard migration flow for current development:

```powershell
cd backend
npm run db:migrate
npm run db:generate
```

If old draft/primer data needs to be backfilled, write and review a one-off PostgreSQL/Prisma script for the specific source dataset before running it.
