/*
  Warnings:

  - You are about to drop the column `roomId` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `visibility` on the `files` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "files" DROP CONSTRAINT "files_roomId_fkey";

-- DropIndex
DROP INDEX "files_roomId_idx";

-- AlterTable
ALTER TABLE "files" DROP COLUMN "roomId",
DROP COLUMN "visibility";

-- DropEnum
DROP TYPE "FileVisibility";
