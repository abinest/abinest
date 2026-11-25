# Prisma

## Realtime room messaging schema

Local and development environments apply the sequence / participant-cursor schema by **hard reset**, not by backfilling historical rows.

```bash
pnpm --filter @abinest/api db:reset
```

Do not introduce a message-sequence or unread backfill job for this change. Migrations are created with `db:create-migration` only; agents must not apply migrations.
