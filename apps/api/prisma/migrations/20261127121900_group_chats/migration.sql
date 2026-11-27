/*
  Warnings:

  - You are about to drop the column `role` on the `room_participants` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('USER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "MessageSystemEvent" AS ENUM ('GROUP_CREATED', 'PARTICIPANT_ADDED', 'PARTICIPANT_REMOVED', 'PARTICIPANT_LEFT', 'GROUP_RENAMED');

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "kind" "MessageKind" NOT NULL DEFAULT 'USER',
ADD COLUMN     "subjectUserId" TEXT,
ADD COLUMN     "systemEvent" "MessageSystemEvent";

-- AlterTable
ALTER TABLE "room_participants" DROP COLUMN "role";

-- AlterTable
ALTER TABLE "rooms" ALTER COLUMN "name" DROP NOT NULL;

-- DropEnum
DROP TYPE "RoomParticipantRole";

-- CreateIndex
CREATE INDEX "messages_subjectUserId_idx" ON "messages"("subjectUserId");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_subjectUserId_fkey" FOREIGN KEY ("subjectUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
