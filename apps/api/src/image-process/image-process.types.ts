/** Catalog profile names accepted by `ImageProcessService.process`. */
export type ImageProfileName = "thumb" | "sm" | "md" | "lg";

export type ImageFit = "cover" | "contain" | "inside";

export type ImageOutputFormat = "webp";

/** One encoded variant produced for a catalog profile. */
export interface ImageVariant {
  name: ImageProfileName;
  buffer: Buffer;
  mimeType: "image/webp";
  byteSize: number;
  width: number;
  height: number;
}

/** Internal catalog entry (not caller-overridable). */
export interface ImageProfileSpec {
  name: ImageProfileName;
  width?: number;
  height?: number;
  fit: ImageFit;
  format: ImageOutputFormat;
  quality: number;
}
