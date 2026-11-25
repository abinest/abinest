-- CreateEnum
CREATE TYPE "PluginInstallSource" AS ENUM ('REGISTRY', 'LOCAL');

-- AlterTable
ALTER TABLE "plugin_installs" ADD COLUMN     "source" "PluginInstallSource" NOT NULL DEFAULT 'LOCAL';
