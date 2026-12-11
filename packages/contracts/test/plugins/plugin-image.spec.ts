import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { detectPluginImageType } from "../../src/plugins/plugin-image";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(text: string): number[] {
  return [...text].map((char) => char.charCodeAt(0));
}

function detect(bytes: number[]) {
  return detectPluginImageType(new Uint8Array(bytes));
}

describe("detectPluginImageType", () => {
  it("detects PNG and WebP by content", () => {
    assert.equal(detect([...PNG, 0]), "image/png");
    assert.equal(detect(ascii("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  });

  it("rejects other content and truncated signatures", () => {
    assert.equal(detect(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
    assert.equal(detect(ascii("RIFF\0\0\0\0WAVEfmt ")), null);
    assert.equal(detect(PNG.slice(0, 7)), null);
    assert.equal(detect([]), null);
  });
});
