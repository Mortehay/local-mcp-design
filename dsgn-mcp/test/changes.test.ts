import { describe, expect, it } from "vitest";
import { addAnnotation, addScreen, changeAnnotation, deleteAnnotation, erasedFields, type ScreenPatch, updateScreen } from "../src/core/changes.js";
import { newDesign, parseDesign, formatDesign } from "../src/core/design.js";
import type { Design, Screen } from "../src/core/schema.js";

const start = addScreen(newDesign("App", { width: 1280, height: 720 }), {
  id: "garage", title: "Garage", mockupPath: "./a.png", prompt: "First", generator: "forge", codeTarget: { component: "Garage.tsx", layoutNotes: "Grid" },
});
const patched = (design: Design, patch: ScreenPatch) => {
  const changed = parseDesign(formatDesign(updateScreen(design, "garage", patch)));
  return changed.screens[0]!;
};
const withScreen = (over: Partial<Screen>): Design => ({ ...start, screens: [{ ...start.screens[0]!, ...over }] });

describe("replacing a mockup", () => {
  it("takes the approval away", () => {
    const screen = patched(withScreen({ status: "implemented", approvedBy: "human" }), { mockupPath: "b.png" });
    expect(screen.status).toBe("draft");
    expect(screen).not.toHaveProperty("approvedBy");
  });

  it("doesn't give the new image the old image's prompt or generator", () => {
    const screen = patched(start, { mockupPath: "b.png" });
    expect(screen).not.toHaveProperty("prompt");
    expect(screen).not.toHaveProperty("generator");
    expect(screen.previousMockups).toEqual([{ id: "mock-1", mockupPath: "./a.png", prompt: "First", generator: "forge" }]);
  });

  it("keeps a prompt that was written before the first image", () => {
    const planned = addScreen(newDesign("App", { width: 1, height: 1 }), { id: "garage", title: "Garage", prompt: "Planned", generator: "forge" });
    expect(patched(planned, { mockupPath: "a.png" })).toMatchObject({ mockupId: "mock-1", prompt: "Planned", generator: "forge", previousMockups: [] });
  });

  it("keeps each image's Pencil frame with it", () => {
    const [first, second] = [{ file: "./app.pen", frame: "a1" }, { file: "./app.pen", frame: "b2" }];
    const linked = withScreen({ pen: first });
    expect(patched(linked, { mockupPath: "b.png", pen: second })).toMatchObject({ pen: second, previousMockups: [{ id: "mock-1", pen: first }] });
    expect(patched(linked, { mockupPath: "b.png" })).not.toHaveProperty("pen");
    expect(patched(linked, { pen: null })).not.toHaveProperty("pen");
    expect(patched(linked, { title: "New title" })).toMatchObject({ pen: first });
    const planned = addScreen(newDesign("App", { width: 1, height: 1 }), { id: "garage", title: "Garage", pen: first });
    expect(patched(planned, { mockupPath: "a.png" })).toMatchObject({ pen: first, previousMockups: [] });
  });

  it("counts on from the highest mockup id", () => {
    const screen = patched(withScreen({ mockupId: "mock-7", previousMockups: [{ id: "mock-old", mockupPath: "x.png" }] }), { mockupPath: "b.png" });
    expect(screen.mockupId).toBe("mock-8");
  });

  it("adds no history for the same image, however its path is written", () => {
    const approved = withScreen({ status: "approved", approvedBy: "human" });
    for (const mockupPath of ["./a.png", "a.png"]) {
      expect(patched(approved, { mockupPath, title: "New title" })).toMatchObject({ title: "New title", status: "approved", mockupId: "mock-1", previousMockups: [] });
    }
  });
});

describe("changing other fields", () => {
  it("leaves alone what isn't mentioned", () => {
    expect(patched(start, { codeTarget: { layoutNotes: "Row" } })).toEqual({ ...start.screens[0], codeTarget: { component: "Garage.tsx", layoutNotes: "Row" } });
  });

  it("clears a field with null", () => {
    const screen = patched(start, { prompt: null, codeTarget: null });
    expect(screen).not.toHaveProperty("prompt");
    expect(screen).not.toHaveProperty("codeTarget");
    expect(patched(start, { codeTarget: { component: null } }).codeTarget).toEqual({ layoutNotes: "Grid" });
  });

  it("names what was erased, but not what moved to the history", () => {
    const screen = start.screens[0]!;
    const erased = (patch: ScreenPatch) => erasedFields(screen, patched(start, patch));
    expect(erased({ prompt: null, codeTarget: { component: null } })).toEqual({ prompt: "First", codeTarget: { component: "Garage.tsx" } });
    expect(erased({ mockupPath: "./b.png", prompt: null, generator: null })).toBeUndefined();
    expect(erased({ title: "New", prompt: "Second" })).toBeUndefined();
  });

  it("doesn't touch the design it was given", () => {
    const before = structuredClone(start);
    updateScreen(start, "garage", { mockupPath: "b.png", title: "Other" });
    expect(start).toEqual(before);
  });
});

describe("changing a note", () => {
  const size = { width: 1280, height: 720 };
  const box = { x: 0, y: 0, w: 10, h: 10 };
  const { design, annotation } = addAnnotation(start, "garage", { box, note: "Bigger", kind: "code", author: "human" }, size);
  const noteIn = (changed: Design) => parseDesign(formatDesign(changed)).screens[0]!.annotations[0];

  it("changes only what is given", () => {
    expect(noteIn(changeAnnotation(design, "garage", annotation.id, { note: "Smaller" }))).toEqual({ ...annotation, note: "Smaller" });
    const moved = { ...box, x: 1270 };
    expect(noteIn(changeAnnotation(design, "garage", annotation.id, { kind: "mockup", box: { box: moved, size } }))).toEqual({ ...annotation, kind: "mockup", box: moved });
  });

  it("refuses a box outside the image or on an earlier image", () => {
    expect(() => changeAnnotation(design, "garage", annotation.id, { box: { box: { ...box, x: 1271 }, size } })).toThrow(/outside the image/);
    const replaced = updateScreen(design, "garage", { mockupPath: "b.png" });
    expect(() => changeAnnotation(replaced, "garage", annotation.id, { box: { box, size } })).toThrow(/earlier image/);
    expect(noteIn(changeAnnotation(replaced, "garage", annotation.id, { note: "Still editable" }))).toMatchObject({ note: "Still editable", mockupId: "mock-1" });
  });

  it("deletes one note, and says so when it is gone already", () => {
    const without = deleteAnnotation(design, "garage", annotation.id);
    expect(noteIn(without)).toBeUndefined();
    expect(() => deleteAnnotation(without, "garage", annotation.id)).toThrow(/no note/);
  });
});
