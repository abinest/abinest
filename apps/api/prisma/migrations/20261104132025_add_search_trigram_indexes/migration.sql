-- Enable pg_trgm for gin_trgm_ops indexes (documented migration-policy exception).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "messages_title_idx" ON "messages" USING GIN ("title" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "messages_body_idx" ON "messages" USING GIN ("body" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "users_name_idx" ON "users" USING GIN ("name" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users" USING GIN ("email" gin_trgm_ops);
