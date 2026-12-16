import { Buffer } from "node:buffer";

export const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const WEBP_BYTES = Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1");

export const LISTED_MANIFEST = {
  id: "hello",
  version: "0.0.1",
  name: "Hello",
  description: "Says hello",
  category: "other",
  engines: { core: ">=0.2.0", sdk: ">=0.2.0" },
};

export const LISTING_FILES: Record<string, Buffer> = {
  "icon.png": PNG_BYTES,
  "screenshots/home.png": PNG_BYTES,
};
