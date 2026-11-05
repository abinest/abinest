export const AVATAR_EXPORT_MAX_SIDE = 512;
export const AVATAR_JPEG_QUALITY = 0.92;
export const AVATAR_FILE_NAME = "avatar.jpg";

/** Square export edge. Never enlarges a source smaller than the max. */
export function avatarExportSide(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 0;
  }
  return Math.min(AVATAR_EXPORT_MAX_SIDE, Math.floor(Math.min(width, height)));
}

export function squareAvatarCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const side = avatarExportSide(source.width, source.height);
  const output = document.createElement("canvas");
  output.width = side;
  output.height = side;
  const context = output.getContext("2d");
  if (!context || side === 0) {
    throw new Error("Unable to export avatar");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, side, side);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, side, side);
  return output;
}

export function avatarFileFromBlob(blob: Blob): File {
  return new File([blob], AVATAR_FILE_NAME, { type: "image/jpeg" });
}

export function canvasToAvatarFile(canvas: HTMLCanvasElement): Promise<File> {
  const square = squareAvatarCanvas(canvas);
  return new Promise((resolve, reject) => {
    square.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Unable to export avatar"));
          return;
        }
        resolve(avatarFileFromBlob(blob));
      },
      "image/jpeg",
      AVATAR_JPEG_QUALITY,
    );
  });
}
