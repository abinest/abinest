import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type CallTileLayoutInput, layoutCallTiles } from "../../src/lib/call-tile-layout.ts";

function layout(change: Partial<CallTileLayoutInput>) {
  return layoutCallTiles({
    width: 1076,
    height: 534,
    joined: 2,
    ringing: 0,
    shared: false,
    ...change,
  });
}

describe("call tile layout", () => {
  it("caps a wide stage at four by four", () => {
    const { cols, rows, pageSize } = layout({ joined: 20 });

    assert.deepEqual([cols, rows, pageSize], [4, 4, 16]);
  });

  it("fits two by four on a phone", () => {
    const { cols, rows, pageSize } = layout({ width: 351, height: 534, joined: 20 });

    assert.deepEqual([cols, rows, pageSize], [2, 4, 8]);
  });

  it("holds fewer rows on a short stage", () => {
    const { rows, pageSize } = layout({ height: 250, joined: 20 });

    assert.deepEqual([rows, pageSize], [2, 8]);
  });

  it("takes the largest tiles for a count that fits one page", () => {
    assert.deepEqual([layout({}).cols, layout({}).rows], [2, 1]);
    assert.deepEqual([layout({ joined: 4 }).cols, layout({ joined: 4 }).rows], [2, 2]);
    assert.deepEqual(
      [layout({ width: 351, joined: 2 }).cols, layout({ width: 351, joined: 2 }).rows],
      [1, 2],
    );
    assert.equal(layout({}).avatarSize, 80);
  });

  it("takes the pager row out of the height only when the tiles page", () => {
    // Four rows of 90 with 16px gaps need 408; the row costs 40.
    assert.equal(layout({ height: 420, joined: 16 }).rows, 4);
    assert.deepEqual(
      [layout({ height: 420, joined: 17 }).rows, layout({ height: 420, joined: 17 }).pageSize],
      [3, 12],
    );
  });

  it("summarises ringing participants only when everyone does not fit a page", () => {
    assert.equal(layout({ joined: 1, ringing: 3 }).summarise, false);
    assert.equal(layout({ joined: 1, ringing: 15 }).summarise, false);
    assert.equal(layout({ joined: 1, ringing: 49 }).summarise, true);
    assert.equal(layout({ joined: 20 }).summarise, false);
  });

  it("fills one row under a shared screen, past four", () => {
    const wide = layout({ shared: true, joined: 20 });
    const phone = layout({ shared: true, width: 351, joined: 20 });

    assert.deepEqual([wide.rows, wide.pageSize, wide.avatarSize], [1, 5, 32]);
    assert.equal(phone.pageSize, 2);
  });

  it("summarises ringing participants that do not fit the row", () => {
    assert.equal(layout({ shared: true, joined: 3, ringing: 2 }).summarise, false);
    assert.equal(layout({ shared: true, joined: 3, ringing: 3 }).summarise, true);
  });

  it("assumes the largest grid before the stage is measured", () => {
    assert.equal(layout({ width: 0, height: 0, joined: 20 }).pageSize, 16);
    assert.equal(layout({ width: 0, height: 0 }).avatarSize, 80);
    assert.equal(layout({ width: 0, height: 0, shared: true }).pageSize, 4);
  });
});
