export type CallTileLayoutInput = Readonly<{
  /** Size of the box holding the tiles and the pager row; 0 before it is measured. */
  width: number;
  height: number;
  joined: number;
  ringing: number;
  shared: boolean;
}>;

export type CallTileLayout = Readonly<{
  cols: number;
  rows: number;
  pageSize: number;
  summarise: boolean;
  avatarSize: number;
}>;

const NARROW_WIDTH = 560;
const GRID_LIMIT = 4;
const MIN_TILE = { width: 160, height: 90 };
const GRID_GAP = { wide: 16, narrow: 8 };
const STRIP_GAP = 8;
const STRIP_TILE = { wide: 192, narrow: 160 };
// Mirrors the pager row's CSS height, plus the 12px that separates it from the tiles.
const PAGE_BAR = { wide: 28 + 12, narrow: 58 + 12 };
const MAX_AVATAR = 80;
const STRIP_AVATAR = 32;
const STRIP_UNMEASURED = 4;

function fitCount(space: number, tile: number, gap: number): number {
  return Math.max(1, Math.floor((space + gap) / (tile + gap)));
}

function tileWidth(width: number, height: number, cols: number, rows: number, gap: number): number {
  return Math.min(
    (width - (cols - 1) * gap) / cols,
    (((height - (rows - 1) * gap) / rows) * 16) / 9,
  );
}

function stripLayout({ width, joined, ringing }: CallTileLayoutInput): CallTileLayout {
  const tile = width <= NARROW_WIDTH ? STRIP_TILE.narrow : STRIP_TILE.wide;
  const pageSize = width > 0 ? fitCount(width, tile, STRIP_GAP) : STRIP_UNMEASURED;
  return {
    cols: pageSize,
    rows: 1,
    pageSize,
    summarise: ringing > 0 && joined + ringing > pageSize,
    avatarSize: STRIP_AVATAR,
  };
}

export function layoutCallTiles(input: CallTileLayoutInput): CallTileLayout {
  if (input.shared) {
    return stripLayout(input);
  }
  const { width, height, joined, ringing } = input;
  const narrow = width > 0 && width <= NARROW_WIDTH;
  const gap = narrow ? GRID_GAP.narrow : GRID_GAP.wide;
  const measured = width > 0 && height > 0;
  const limits = (space: number) => ({
    cols: measured ? Math.min(GRID_LIMIT, fitCount(width, MIN_TILE.width, gap)) : GRID_LIMIT,
    rows: measured ? Math.min(GRID_LIMIT, fitCount(space, MIN_TILE.height, gap)) : GRID_LIMIT,
  });

  const whole = limits(height);
  const summarise = ringing > 0 && joined + ringing > whole.cols * whole.rows;
  const shown = summarise ? joined : joined + ringing;
  // Decided against the whole box, so the row appearing cannot hide itself again.
  const barred = summarise || shown > whole.cols * whole.rows;
  const space = barred ? height - (narrow ? PAGE_BAR.narrow : PAGE_BAR.wide) : height;
  const most = limits(space);
  const pageSize = most.cols * most.rows;

  let { cols, rows } = most;
  // Every page of a paged call keeps one tile size; a single page takes the largest that fits.
  if (shown <= pageSize) {
    let best = -Infinity;
    for (let candidate = 1; candidate <= most.cols; candidate += 1) {
      const needed = Math.max(1, Math.ceil(shown / candidate));
      const size = measured ? tileWidth(width, space, candidate, needed, gap) : candidate;
      if (needed <= most.rows && size > best) {
        best = size;
        cols = candidate;
        rows = needed;
      }
    }
  }

  const tileHeight = (tileWidth(width, space, cols, rows, gap) * 9) / 16;
  return {
    cols,
    rows,
    pageSize,
    summarise,
    avatarSize: measured ? Math.min(MAX_AVATAR, Math.round(tileHeight * 0.46)) : MAX_AVATAR,
  };
}
