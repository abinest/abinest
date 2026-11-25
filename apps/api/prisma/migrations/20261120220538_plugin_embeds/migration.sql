-- CreateTable
CREATE TABLE "plugin_embeds" (
    "id" TEXT NOT NULL,
    "pluginId" VARCHAR(64) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "ref" VARCHAR(128) NOT NULL,
    "roomId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plugin_embeds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plugin_embeds_roomId_idx" ON "plugin_embeds"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "plugin_embeds_pluginId_kind_ref_key" ON "plugin_embeds"("pluginId", "kind", "ref");

-- AddForeignKey
ALTER TABLE "plugin_embeds" ADD CONSTRAINT "plugin_embeds_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
