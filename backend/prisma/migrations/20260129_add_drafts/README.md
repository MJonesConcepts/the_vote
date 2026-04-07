MongoDB schema changes (Prisma)

Prisma Migrate doesn't generate SQL for MongoDB. Apply this schema change with:

1) npx prisma db push
2) npx prisma generate

If you need to backfill draft data from existing primers, write a one-off script to copy
primer documents into draft with matching fields.
