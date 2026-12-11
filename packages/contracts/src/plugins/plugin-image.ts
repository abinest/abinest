const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];

/** Judged by content: a file name does not stop SVG from arriving as `.png`. */
export function detectPluginImageType(bytes: Uint8Array): "image/png" | "image/webp" | null {
  if (hasBytes(bytes, PNG_SIGNATURE, 0)) {
    return "image/png";
  }
  if (hasBytes(bytes, RIFF_SIGNATURE, 0) && hasBytes(bytes, WEBP_SIGNATURE, 8)) {
    return "image/webp";
  }
  return null;
}

function hasBytes(bytes: Uint8Array, expected: number[], offset: number): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}
