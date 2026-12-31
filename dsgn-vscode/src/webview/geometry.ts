export interface Size { width: number; height: number }
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
/** fit follows the size of the pane; a number is a fixed scale, where 1 shows one image pixel per CSS pixel. */
export type Zoom = "fit" | number;

export const MARGIN = 24;
const STEPS = [0.02, 0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 8];
const MIN = 0.1;
const MAX = STEPS.at(-1)!;

export const clampScale = (scale: number, min = MIN) => Math.min(MAX, Math.max(min, scale));

/** The scale for an image in a pane. Small images are never enlarged to fit. */
export function scaleOf(zoom: Zoom, image: Size, pane: Size): number {
  if (zoom !== "fit") return clampScale(zoom);
  return clampScale(Math.min(1, (pane.width - 2 * MARGIN) / image.width, (pane.height - 2 * MARGIN) / image.height));
}

export function nextStep(scale: number, direction: 1 | -1, min = MIN): number {
  const beyond = (step: number) => (direction === 1 ? step > scale + 0.001 : step < scale - 0.001);
  return clampScale((direction === 1 ? STEPS.find(beyond) : STEPS.findLast(beyond)) ?? scale, min);
}

/** Where a note's box goes on the scaled image, in CSS pixels. */
export function placeBox({ x, y, w, h }: Box, scale: number) {
  return { left: x * scale, top: y * scale, width: w * scale, height: h * scale };
}

/** The box between two points on the image, in whole pixels and inside it. */
export function boxBetween(a: Point, b: Point, { width, height }: Size): Box {
  const inside = (value: number, max: number) => Math.round(Math.min(max, Math.max(0, value)));
  const [left, right] = [inside(Math.min(a.x, b.x), width), inside(Math.max(a.x, b.x), width)];
  const [top, bottom] = [inside(Math.min(a.y, b.y), height), inside(Math.max(a.y, b.y), height)];
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** A box to start from when it is typed instead of drawn. */
export function middleBox({ width, height }: Size): Box {
  return boxBetween({ x: width * 0.375, y: height * 0.375 }, { x: width * 0.625, y: height * 0.625 }, { width, height });
}

export function boxProblem({ x, y, w, h }: Box, { width, height }: Size): string | undefined {
  if (![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0)) return "Fill in all four numbers of the box.";
  if (w < 1 || h < 1) return "The box needs a width and a height.";
  if (x + w > width || y + h > height) return `The box goes outside the ${width} × ${height} image.`;
  return undefined;
}
