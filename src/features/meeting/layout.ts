// Where the people of a call are put on the screen. Pure arithmetic, no imports, so
// node --test can run it. The component only measures its container and applies the plan.

export interface Size {
  width: number;
  height: number;
}

export interface GridPlan {
  columns: number;
  rows: number;
  /** Every tile has the same size, so nobody grows or shrinks when someone joins. */
  tile: Size;
  /** How many tiles sit on each row, top to bottom; a short last row is centred. */
  perRow: number[];
}

/** A tile is a 16:9 picture; faces stay readable and a camera is never cropped hard. */
export const TILE_ASPECT = 16 / 9;
export const GAP = 12;
const MIN_TILE_WIDTH = 120;
/** A strip tile smaller than this stops being a face. */
const MIN_STRIP_TILE = 96;

function fit(columns: number, rows: number, area: Size, gap: number): Size {
  const maxWidth = (area.width - gap * (columns - 1)) / columns;
  const maxHeight = (area.height - gap * (rows - 1)) / rows;
  const width = Math.max(0, Math.min(maxWidth, maxHeight * TILE_ASPECT));
  return { width: Math.floor(width), height: Math.floor(width / TILE_ASPECT) };
}

/**
 * The grid of `count` equal tiles that gives each the most picture in `area`.
 * 1 person is one large tile, 2 sit side by side on a wide area and stack on a tall one,
 * 3 and 4 become a 2x2 block (a lone third tile is centred), 5 become 3 over 2.
 */
export function planGrid(count: number, area: Size, gap: number = GAP): GridPlan {
  const n = Math.max(1, Math.floor(count));
  let best: { columns: number; rows: number; tile: Size } | null = null;
  for (let columns = 1; columns <= n; columns += 1) {
    const rows = Math.ceil(n / columns);
    const tile = fit(columns, rows, area, gap);
    // More picture wins; at equal picture prefer the arrangement with fewer empty cells,
    // then the wider one (rows of faces read better than columns of them).
    const empty = columns * rows - n;
    const bestEmpty = best ? best.columns * best.rows - n : Infinity;
    const better =
      !best ||
      tile.width > best.tile.width ||
      (tile.width === best.tile.width && (empty < bestEmpty || (empty === bestEmpty && columns > best.columns)));
    if (better) best = { columns, rows, tile };
  }
  const { columns, rows, tile } = best!;
  const perRow: number[] = [];
  for (let left = n; left > 0; left -= columns) perRow.push(Math.min(columns, left));
  return { columns, rows, tile, perRow };
}

export interface PresentationPlan {
  /** Where the strip of people sits next to the shared screen. */
  strip: "side" | "bottom";
  stripSize: Size;
  tile: Size;
  /** What is left for the shared screen. */
  main: Size;
}

/** The shared screen is the main picture; people shrink to a strip. */
export function planPresentation(count: number, area: Size, gap: number = GAP): PresentationPlan {
  const n = Math.max(1, Math.floor(count));
  const wide = area.width >= 720 && area.width >= area.height * 1.15;
  if (wide) {
    // The strip is as wide as the plan wants, but never so wide that n tiles stacked
    // under each other (and their gaps) outgrow the stage: nobody needs scrolling to be seen.
    const wanted = Math.round(Math.min(280, Math.max(160, area.width * 0.2)));
    const fitting = Math.floor(((area.height - gap * (n - 1)) / n) * TILE_ASPECT);
    const width = Math.max(MIN_STRIP_TILE, Math.min(wanted, fitting));
    const tile = { width, height: Math.floor(width / TILE_ASPECT) };
    return {
      strip: "side",
      stripSize: { width, height: area.height },
      tile,
      main: { width: Math.max(0, area.width - width - gap), height: area.height },
    };
  }
  // Narrow or tall: a row under the screen, as high as the tiles that fit across need.
  const across = Math.max(1, Math.min(n, Math.floor((area.width + gap) / (MIN_TILE_WIDTH + gap))));
  const tileWidth = Math.floor(Math.min(180, (area.width - gap * (across - 1)) / across));
  const tile = { width: tileWidth, height: Math.floor(tileWidth / TILE_ASPECT) };
  const height = tile.height;
  return {
    strip: "bottom",
    stripSize: { width: area.width, height },
    tile,
    main: { width: area.width, height: Math.max(0, area.height - height - gap) },
  };
}

/** Initials for a camera-off tile; never the whole name, never empty. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = Array.from(parts[0])[0] ?? "?";
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? "") : "";
  return (first + last).toLocaleUpperCase("vi");
}
