import { describe, expect, it } from "vitest";
import { keepInPlace, layOut } from "../src/webview/board";
import { nextStep, placeBox, scaleOf } from "../src/webview/geometry";
import { chooseScreen, idFrom, splitNotes } from "../src/webview/notes";

const hd = { width: 1280, height: 720 };

describe("zoom", () => {
  it("fits the whole image with a margin, and never enlarges a small one", () => {
    expect(scaleOf("fit", hd, { width: 688, height: 2000 })).toBe(0.5);
    expect(scaleOf("fit", hd, { width: 5000, height: 408 })).toBe(0.5);
    expect(scaleOf("fit", { width: 100, height: 100 }, { width: 1000, height: 1000 })).toBe(1);
  });

  it("stays within its limits", () => {
    expect(scaleOf(100, hd, hd)).toBe(8);
    expect(scaleOf("fit", hd, { width: 0, height: 0 })).toBe(0.1);
    expect([nextStep(8, 1), nextStep(0.1, -1)]).toEqual([8, 0.1]);
  });

  it("steps from any scale to the next round one", () => {
    expect([nextStep(0.6, 1), nextStep(0.6, -1), nextStep(1, 1), nextStep(1, -1)]).toEqual([0.67, 0.5, 1.25, 0.75]);
  });

  it.each([0.1, 0.5, 1, 3])("puts a box on the same image pixels at scale %s", (scale) => {
    const { left, top, width, height } = placeBox({ x: 40, y: 560, w: 220, h: 90 }, scale);
    expect([left, top, width, height].map((n) => Math.round((n / scale) * 1000) / 1000)).toEqual([40, 560, 220, 90]);
  });
});

describe("what is shown", () => {
  const note = (id: string, mockupId?: string) => ({ id, mockupId, box: { x: 0, y: 0, w: 1, h: 1 }, note: id, kind: "code" as const, author: "human" as const, resolved: false });

  it("draws only notes of the image that is shown, and keeps each note's number", () => {
    const { here, elsewhere } = splitNotes([note("a", "mock-1"), note("b", "mock-2"), note("c")], "mock-2");
    expect(here.map((n) => [n.id, n.number])).toEqual([["b", 2]]);
    expect(elsewhere.map((n) => [n.id, n.number])).toEqual([["a", 1], ["c", 3]]);
  });

  it("draws notes on the viewport when there is no image", () => {
    expect(splitNotes([note("a")], undefined).here).toHaveLength(1);
  });

  it("makes an id from any title", () => {
    expect(idFrom("Main Garage!", [])).toBe("main-garage");
    expect(idFrom("  Café & Bar ", ["cafe-bar", "cafe-bar-2"])).toBe("cafe-bar-3");
    expect(idFrom("Гараж", ["screen"])).toBe("screen-2");
  });

  it("keeps the chosen screen, and takes the first when it is gone", () => {
    const screens = [{ id: "a" }, { id: "b" }];
    expect(chooseScreen(screens, "b")?.id).toBe("b");
    expect(chooseScreen(screens, "gone")?.id).toBe("a");
    expect(chooseScreen([], "a")).toBeUndefined();
  });
});

describe("the board", () => {
  const pane = { width: 1200, height: 800 };
  const screens = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}` }));

  it.each([1, 2, 5, 50])("fits %s screens in the pane, in order and without overlap", (n) => {
    const { tiles, width, height } = layOut(screens(n), hd, pane, "fit");
    expect([width, height]).toEqual([1200, 800]);
    expect(tiles.map((t) => t.id)).toEqual(screens(n).map((s) => s.id));
    tiles.forEach(({ box: a }, i) => {
      expect(a.x >= 24 && a.y >= 24 && a.x + a.w <= 1176.01 && a.y + a.h + 40 <= 776.01).toBe(true);
      for (const { box: b } of tiles.slice(i + 1)) expect(b.x >= a.x + a.w || b.y >= a.y + a.h + 40).toBe(true);
    });
  });

  it("draws images of all sizes equally wide, in their own proportions", () => {
    const { tiles } = layOut([{ id: "a", image: { width: 1920, height: 1080 } }, { id: "b", image: { width: 640, height: 1280 } }, { id: "c" }], hd, pane, 0.25);
    expect(tiles.map(({ box }) => [box.w, box.h])).toEqual([[320, 180], [320, 640], [320, 180]]);
  });

  it("keeps the point under the pointer when zooming", () => {
    const [before, after] = [layOut(screens(9), hd, pane, 0.5), layOut(screens(9), hd, pane, 2)];
    const at = { x: 700, y: 300 };
    const scroll = keepInPlace(before, after, { x: 200, y: 150 }, at);
    const from = before.tiles.find(({ box: b }) => 900 >= b.x && 900 <= b.x + b.w && 450 >= b.y && 450 <= b.y + b.h)!;
    const to = after.tiles.find((t) => t.id === from.id)!.box;
    expect((scroll.x + at.x - to.x) / to.w).toBeCloseTo((900 - from.box.x) / from.box.w);
    expect((scroll.y + at.y - to.y) / to.h).toBeCloseTo((450 - from.box.y) / from.box.h);
  });

  it("stays where it is when other screens are added or removed", () => {
    const before = layOut(screens(9), hd, pane, 1);
    const scroll = { x: 1500, y: 900 };
    const at = { x: 600, y: 400 };
    expect(keepInPlace(before, layOut(screens(9), hd, pane, 1), scroll, at)).toEqual(scroll);
    const after = layOut(screens(30).slice(1), hd, pane, 1);
    const moved = keepInPlace(before, after, scroll, at);
    const shift = (id: string) => ({ from: before.tiles.find((t) => t.id === id)!.box, to: after.tiles.find((t) => t.id === id)!.box });
    const { from, to } = shift("s4");
    expect([moved.x - to.x, moved.y - to.y]).toEqual([scroll.x - from.x, scroll.y - from.y]);
  });
});
