import { ErrorCode } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import sharp from "sharp";

import { AppException } from "../common/errors/app.exception";

import {
  type ImageProfileName,
  type ImageProfileSpec,
  type ImageVariant,
} from "./image-process.types";
import { IMAGE_PROFILES, isImageProfileName } from "./image-profiles";

@Injectable()
export class ImageProcessService {
  async process(input: Buffer, profiles: ImageProfileName[]): Promise<ImageVariant[]> {
    this.assertProfileList(profiles);

    let pipeline: sharp.Sharp;
    try {
      // rotate() applies EXIF orientation; animated sources yield the first frame by default.
      pipeline = sharp(input, { failOn: "error" }).rotate();
      await pipeline.metadata();
    } catch (error) {
      throw this.processFailed(error);
    }

    const variants: ImageVariant[] = [];
    try {
      for (const name of profiles) {
        variants.push(await this.encodeVariant(pipeline.clone(), IMAGE_PROFILES[name]));
      }
    } catch (error) {
      throw this.processFailed(error);
    }

    return variants;
  }

  private async encodeVariant(image: sharp.Sharp, spec: ImageProfileSpec): Promise<ImageVariant> {
    const resized = image.resize({
      width: spec.width,
      height: spec.height,
      fit: spec.fit,
      withoutEnlargement: true,
    });

    const { data, info } = await resized
      .webp({ quality: spec.quality })
      .toBuffer({ resolveWithObject: true });

    if (!info.width || !info.height) {
      throw this.processFailed(new Error("Encoded variant missing dimensions."));
    }

    return {
      name: spec.name,
      buffer: data,
      mimeType: "image/webp",
      byteSize: data.byteLength,
      width: info.width,
      height: info.height,
    };
  }

  private assertProfileList(profiles: ImageProfileName[]): void {
    if (profiles.length === 0) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "At least one image profile is required.",
      });
    }

    const seen = new Set<string>();
    for (const name of profiles) {
      if (typeof name !== "string" || !isImageProfileName(name)) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: `Unknown image profile: ${String(name)}.`,
        });
      }
      if (seen.has(name)) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: `Duplicate image profile: ${name}.`,
        });
      }
      seen.add(name);
    }
  }

  private processFailed(cause: unknown): AppException {
    return new AppException(ErrorCode.IMAGE_PROCESS_FAILED, {
      detail: "Image could not be processed.",
      cause,
    });
  }
}
