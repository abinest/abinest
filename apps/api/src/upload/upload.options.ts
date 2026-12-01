import {
  ErrorCode,
  fileExtensionOf,
  type UPLOAD_PRESETS,
  type UploadPreset,
} from "@abinest/contracts";
import { type MulterModuleOptions } from "@nestjs/platform-express";

import { AppException } from "../common/errors/app.exception";
import { type SystemSettingsService } from "../system-settings/system-settings.service";

type FileFilter = NonNullable<MulterModuleOptions["fileFilter"]>;
type CandidateFile = Parameters<FileFilter>[1];

function fileFilterFor(accepts: (file: CandidateFile) => boolean): FileFilter {
  return (_request, file, callback) => {
    if (accepts(file)) {
      callback(null, true);
      return;
    }
    callback(
      new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED, { detail: "File type is not allowed." }),
      false,
    );
  };
}

/** Both functions read the settings on every request, so a change needs no restart. */
export function adminUploadOptions(settings: SystemSettingsService): MulterModuleOptions {
  const limits = () => ({ fileSize: settings.get("files").maxByteSize });
  return {
    // Safe: multer also accepts a function of the request, which Nest's type omits.
    limits: limits as unknown as MulterModuleOptions["limits"],
    fileFilter: fileFilterFor((file) => {
      const { allowedExtensions } = settings.get("files");
      if (allowedExtensions === null) {
        return true;
      }
      const extension = fileExtensionOf(file.originalname);
      return extension !== null && allowedExtensions.includes(extension);
    }),
  };
}

/**
 * Nest merges these over the module options key by key, so both keys must be set or the admin
 * rule for the missing one keeps applying.
 */
export function presetUploadOptions(
  preset: (typeof UPLOAD_PRESETS)[UploadPreset],
): Required<Pick<MulterModuleOptions, "limits" | "fileFilter">> {
  const mimeTypes = new Set<string>(preset.mimeTypes);
  return {
    limits: { fileSize: preset.maxByteSize },
    fileFilter: fileFilterFor((file) => mimeTypes.has(file.mimetype)),
  };
}
