import { type Box, clampScale, MARGIN, type Point, type Size, type Zoom } from "./geometry";

/** The space under a screen for its title and status, in CSS pixels at every zoom. */
export const LABEL = 40;
const GAP = 16;
/** Lower than for a single image, so that many screens fit. */
export const MIN_SCALE = 0.02;

export interface Tile {
  id: string;
  /** The image without its label, in CSS pixels. */
  box: Box;
}
export interface Board extends Size {
  scale: number;
  tiles: Tile[];
}

/** Places screens in rows, in their order. Every image is drawn as wide as the viewport, so they can be compared. */
export function layOut(screens: { id: string; image?: Size }[], viewport: Size, pane: Size, zoom: Zoom): Board {
  const heights = screens.map(({ image }) => (image ? (viewport.width * image.height) / image.width : viewport.height));
  const rowsOf = (columns: number) =>
    Array.from({ length: Math.ceil(heights.length / columns) }, (_, row) => Math.max(...heights.slice(row * columns, (row + 1) * columns)));
  const fitOf = (columns: number) => {
    const rows = rowsOf(columns);
    const across = (pane.width - 2 * MARGIN - (columns - 1) * GAP) / (columns * viewport.width);
    const down = (pane.height - 2 * MARGIN - rows.length * LABEL - (rows.length - 1) * GAP) / rows.reduce((a, b) => a + b, 0);
    return Math.min(1, across, down);
  };
  let columns = 1;
  for (let more = 2; more <= heights.length; more++) if (fitOf(more) >= fitOf(columns)) columns = more;

  const scale = clampScale(zoom === "fit" ? fitOf(columns) : zoom, MIN_SCALE);
  const rows = rowsOf(columns).map((height) => height * scale);
  const width = columns * viewport.width * scale + (columns - 1) * GAP + 2 * MARGIN;
  const height = rows.reduce((sum, row) => sum + row + LABEL + GAP, 2 * MARGIN - GAP);
  const left = MARGIN + Math.max(0, pane.width - width) / 2;
  let y = MARGIN + Math.max(0, pane.height - height) / 2;
  const tops = rows.map((row) => {
    const top = y;
    y += row + LABEL + GAP;
    return top;
  });
  return {
    scale,
    width: Math.max(width, pane.width),
    height: Math.max(height, pane.height),
    tiles: screens.map(({ id }, i) => ({
      id,
      box: { x: left + (i % columns) * (viewport.width * scale + GAP), y: tops[Math.floor(i / columns)]!, w: viewport.width * scale, h: heights[i]! * scale },
    })),
  };
}

/** The scroll position that keeps the screen nearest to a point of the pane under that point when the board changes. */
export function keepInPlace(before: Board, after: Board, scroll: Point, at: Point): Point {
  const x = scroll.x + at.x;
  const y = scroll.y + at.y;
  const distance = ({ box }: Tile) => Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h));
  let nearest: { from: Box; to: Box; distance: number } | undefined;
  for (const tile of before.tiles) {
    const to = after.tiles.find((t) => t.id === tile.id)?.box;
    if (to && distance(tile) < (nearest?.distance ?? Infinity)) nearest = { from: tile.box, to, distance: distance(tile) };
  }
  if (!nearest) return scroll;
  const { from, to } = nearest;
  const ratio = after.scale / before.scale;
  return { x: to.x + (x - from.x) * ratio - at.x, y: to.y + (y - from.y) * ratio - at.y };
}
