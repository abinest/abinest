/*
  Warnings:

  - A unique constraint covering the columns `[personaUserId]` on the table `plugin_installs` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'BOT';

-- AlterTable
ALTER TABLE "plugin_installs" ADD COLUMN     "personaUserId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "plugin_installs_personaUserId_key" ON "plugin_installs"("personaUserId");

-- AddForeignKey
ALTER TABLE "plugin_installs" ADD CONSTRAINT "plugin_installs_personaUserId_fkey" FOREIGN KEY ("personaUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
