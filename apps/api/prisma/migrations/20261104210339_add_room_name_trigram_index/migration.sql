-- CreateIndex
CREATE INDEX "rooms_name_idx" ON "rooms" USING GIN ("name" gin_trgm_ops);
