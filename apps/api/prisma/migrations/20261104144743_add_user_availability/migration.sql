-- CreateEnum
CREATE TYPE "UserAvailability" AS ENUM ('AVAILABLE', 'AWAY', 'BUSY', 'DO_NOT_DISTURB', 'INVISIBLE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "availability" "UserAvailability" NOT NULL DEFAULT 'AVAILABLE';
