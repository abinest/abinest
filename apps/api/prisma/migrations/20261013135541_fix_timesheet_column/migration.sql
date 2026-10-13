/*
  Warnings:

  - You are about to drop the column `minutes` on the `timesheets` table. All the data in the column will be lost.
  - Added the required column `seconds` to the `timesheets` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "timesheets" DROP COLUMN "minutes",
ADD COLUMN     "seconds" INTEGER NOT NULL;
