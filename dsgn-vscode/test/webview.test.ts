import { describe, expect, it } from "vitest";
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
