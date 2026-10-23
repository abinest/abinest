import { type ImageProfileName, type ImageProfileSpec } from "./image-process.types";

/** Fixed named profiles — callers select by name only. */
export const IMAGE_PROFILES: Record<ImageProfileName, ImageProfileSpec> = {
  thumb: {
    name: "thumb",
    width: 64,
    height: 64,
    fit: "cover",
    format: "webp",
    quality: 80,
  },
  sm: {
    name: "sm",
    width: 256,
    height: 256,
    fit: "cover",
    format: "webp",
    quality: 80,
  },
  md: {
    name: "md",
    width: 800,
    fit: "inside",
    format: "webp",
    quality: 80,
  },
  lg: {
    name: "lg",
    width: 1600,
    fit: "inside",
    format: "webp",
    quality: 80,
  },
};

export const IMAGE_PROFILE_NAMES = Object.keys(IMAGE_PROFILES) as ImageProfileName[];

export function isImageProfileName(value: string): value is ImageProfileName {
  return Object.prototype.hasOwnProperty.call(IMAGE_PROFILES, value);
}
