-- AlterEnum
ALTER TYPE "RoomKind" ADD VALUE 'PLUGIN';

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "pluginId" VARCHAR(64),
ADD COLUMN     "pluginRoomType" VARCHAR(32);

-- CreateIndex
CREATE INDEX "rooms_pluginId_idx" ON "rooms"("pluginId");
