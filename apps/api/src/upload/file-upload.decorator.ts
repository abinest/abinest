import { UPLOAD_PRESETS, type UploadPreset } from "@abinest/contracts";
import { UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";

import { presetUploadOptions } from "./upload.options";

/** Every upload route uses this. Without a preset the admin's `files` settings apply. */
export function FileUpload(preset?: UploadPreset): MethodDecorator {
  // An explicit `limits: undefined` would erase the module's, so no preset passes no options.
  const options = preset ? presetUploadOptions(UPLOAD_PRESETS[preset]) : undefined;
  return UseInterceptors(FileInterceptor("file", options));
}
