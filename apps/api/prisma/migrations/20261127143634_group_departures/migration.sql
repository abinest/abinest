-- AlterTable
ALTER TABLE "room_participants" ADD COLUMN     "leftAt" TIMESTAMP(3),
ADD COLUMN     "leftSequence" INTEGER,
ADD COLUMN     "nameAtLeave" TEXT;
