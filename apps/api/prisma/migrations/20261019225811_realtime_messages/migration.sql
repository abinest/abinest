/*
  Warnings:

  - A unique constraint covering the columns `[roomId,sequence]` on the table `messages` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `lastActivityAt` to the `messages` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sequence` to the `messages` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "lastActivityAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "sequence" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "room_participants" ADD COLUMN     "lastReadSequence" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "lastMessageSequence" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "messages_roomId_lastActivityAt_idx" ON "messages"("roomId", "lastActivityAt");

-- CreateIndex
CREATE UNIQUE INDEX "messages_roomId_sequence_key" ON "messages"("roomId", "sequence");
