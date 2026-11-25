-- CreateIndex
CREATE INDEX "files_originalName_idx" ON "files" USING GIN ("originalName" gin_trgm_ops);
