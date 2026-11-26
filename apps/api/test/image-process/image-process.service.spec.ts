import { ErrorCode } from "@abinest/contracts";
import sharp from "sharp";

import { type AppException } from "../../src/common/errors/app.exception";
import { ImageProcessService } from "../../src/image-process/image-process.service";
import { type ImageProfileName } from "../../src/image-process/image-process.types";

describe("ImageProcessService", () => {
  const service = new ImageProcessService();

  let jpegFixture: Buffer;
  let pngFixture: Buffer;

  beforeAll(async () => {
    jpegFixture = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 3,
        background: { r: 40, g: 120, b: 200 },
      },
    })
      .jpeg()
      .toBuffer();

    pngFixture = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 3,
        background: { r: 20, g: 180, b: 90 },
      },
    })
      .png()
      .toBuffer();
  });

  it("returns webp variants in request order for sm and lg", async () => {
    const variants = await service.process(jpegFixture, ["sm", "lg"]);

    expect(variants).toHaveLength(2);
    expect(variants[0]?.name).toBe("sm");
    expect(variants[0]?.mimeType).toBe("image/webp");
    expect(variants[0]?.byteSize).toBeGreaterThan(0);
    expect(variants[0]?.width).toBe(256);
    expect(variants[0]?.height).toBe(256);
    expect(variants[0]?.buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");

    expect(variants[1]?.name).toBe("lg");
    expect(variants[1]?.mimeType).toBe("image/webp");
    expect(variants[1]?.width).toBeLessThanOrEqual(1600);
    expect(variants[1]?.width).toBe(400);
    expect(variants[1]?.height).toBe(300);
  });

  it("encodes a png source for thumb and md", async () => {
    const variants = await service.process(pngFixture, ["thumb", "md"]);

    expect(variants.map((v) => v.name)).toEqual(["thumb", "md"]);
    expect(variants[0]?.width).toBe(64);
    expect(variants[0]?.height).toBe(64);
    expect(variants[1]?.width).toBeLessThanOrEqual(800);
    expect(variants.map((v) => v.mimeType)).toEqual(["image/webp", "image/webp"]);
  });

  it("rejects an empty profile list", async () => {
    await expect(service.process(jpegFixture, [])).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    } satisfies Partial<AppException>);
  });

  it("rejects an unknown profile name", async () => {
    const profiles = ["xl"] as unknown as ImageProfileName[];
    await expect(service.process(jpegFixture, profiles)).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    } satisfies Partial<AppException>);
  });

  it("rejects duplicate profile names", async () => {
    await expect(service.process(jpegFixture, ["thumb", "thumb"])).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    } satisfies Partial<AppException>);
  });

  it("rejects a non-image buffer", async () => {
    await expect(
      service.process(Buffer.from("not-an-image", "utf8"), ["sm"]),
    ).rejects.toMatchObject({
      code: ErrorCode.IMAGE_PROCESS_FAILED,
    } satisfies Partial<AppException>);
  });
});
