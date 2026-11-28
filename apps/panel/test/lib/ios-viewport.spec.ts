import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { limitViewportScaleOnIos } from "../../src/lib/ios-viewport.ts";

const ORIGINAL = "width=device-width, initial-scale=1.0";
const LIMITED = `${ORIGINAL}, maximum-scale=1`;

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

function viewportFor(userAgent: string, maxTouchPoints: number): string {
  const viewport = { content: ORIGINAL };
  limitViewportScaleOnIos({ userAgent, maxTouchPoints }, viewport);
  return viewport.content;
}

describe("limitViewportScaleOnIos", () => {
  it("limits the scale on iPhone", () => {
    const userAgent =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    assert.equal(viewportFor(userAgent, 5), LIMITED);
  });

  it("limits the scale on an iPad user agent", () => {
    const userAgent =
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    assert.equal(viewportFor(userAgent, 5), LIMITED);
  });

  it("limits the scale on iPod", () => {
    const userAgent =
      "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1";
    assert.equal(viewportFor(userAgent, 5), LIMITED);
  });

  it("limits the scale on an iPad that identifies as Mac", () => {
    assert.equal(viewportFor(MAC, 5), LIMITED);
  });

  it("leaves a desktop Mac unchanged", () => {
    assert.equal(viewportFor(MAC, 0), ORIGINAL);
    assert.equal(viewportFor(MAC, 1), ORIGINAL);
  });

  it("leaves Android unchanged", () => {
    const userAgent =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
    assert.equal(viewportFor(userAgent, 5), ORIGINAL);
  });

  it("leaves Windows and Linux desktops unchanged", () => {
    const windows =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    const linux = "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0";
    assert.equal(viewportFor(windows, 10), ORIGINAL);
    assert.equal(viewportFor(linux, 0), ORIGINAL);
  });

  it("does nothing without a viewport tag", () => {
    assert.doesNotThrow(() => limitViewportScaleOnIos({ userAgent: MAC, maxTouchPoints: 5 }, null));
  });
});
