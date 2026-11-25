import { type File as FileContract } from "@abinest/contracts";

import { type File as FileRow } from "../generated/prisma/client";

export function toFile(row: FileRow): FileContract {
  return {
    id: row.id,
    originalName: row.originalName,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    createdAt: row.createdAt.toISOString(),
  };
}
