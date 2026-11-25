-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "position" INTEGER;

-- AlterTable
ALTER TABLE "workspaces" ADD COLUMN     "position" INTEGER;

-- CreateIndex
CREATE INDEX "rooms_workspaceId_position_idx" ON "rooms"("workspaceId", "position");

-- CreateIndex
CREATE INDEX "workspaces_projectId_position_idx" ON "workspaces"("projectId", "position");

-- Backfill workspace positions by name, then id, dense per project.
WITH ranked AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (PARTITION BY "projectId" ORDER BY name ASC, id ASC) - 1)::integer AS position
  FROM "workspaces"
)
UPDATE "workspaces" AS w
SET position = ranked.position
FROM ranked
WHERE w.id = ranked.id;

-- Backfill active workspace-room positions by name, then id, dense per workspace.
WITH ranked AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (PARTITION BY "workspaceId" ORDER BY name ASC, id ASC) - 1)::integer AS position
  FROM "rooms"
  WHERE "workspaceId" IS NOT NULL
    AND kind IN ('ANNOUNCEMENT', 'CHAT')
)
UPDATE "rooms" AS r
SET position = ranked.position
FROM ranked
WHERE r.id = ranked.id;

-- Workspace.position is required after backfill.
ALTER TABLE "workspaces" ALTER COLUMN "position" SET NOT NULL;
