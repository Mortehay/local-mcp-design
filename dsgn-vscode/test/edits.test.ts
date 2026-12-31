import { parseDesign } from "@dsgn/core/design";
import { describe, expect, it } from "vitest";
import type { Edit } from "../src/messages";
import { type OpenFile, saveEdit } from "../src/save";
import { type Draft, draftOf, editOf, needsNewBox } from "../src/webview/drafts";
import { boxBetween, boxProblem, middleBox } from "../src/webview/geometry";

const size = { width: 1280, height: 720 };
const box = { x: 10, y: 20, w: 30, h: 40 };
const existing = { id: "ann-1", mockupId: "mock-1", box, note: "Old", kind: "code" as const, author: "llm" as const, resolved: false };
const design = (over = {}, annotations: object[] = [existing]) =>
  JSON.stringify({ version: "0.1.0", name: "App", viewport: size, screens: [{ id: "garage", title: "Garage", mockupId: "mock-1", mockupPath: "a.png", annotations, ...over }] });
const add: Edit = { type: "addNote", screenId: "garage", note: "New", kind: "mockup", drawn: { box, size, mockupId: "mock-1" } };

/** A file that is open in an editor, which loads outside changes after a delay, as VS Code does. */
function fakeFile(text: string, over: Partial<OpenFile> = {}) {
  const state = { shown: text, disk: text, isLocked: false };
  const file: OpenFile = {
    text: () => state.shown,
    hasUnsavedText: () => state.shown !== state.disk && unsaved,
    textOnDisk: async () => state.disk,
    replace: async (next) => {
      state.shown = next;
      return (unsaved = true);
    },
    save: async () => {
      expect(state.isLocked).toBe(true);
      state.disk = state.shown;
      unsaved = false;
      return true;
    },
    locked: async (work) => {
      state.isLocked = true;
      return work().finally(() => (state.isLocked = false));
    },
    ...over,
  };
  let unsaved = false;
  return { file, state, notes: () => parseDesign(state.disk).screens[0]!.annotations };
}

describe("saving the owner's edits", () => {
  it("adds a note by the owner to the current image and saves it", async () => {
    const { file, notes } = fakeFile(design());
    const { noteId, problem } = await saveEdit(file, add);
    expect(problem).toBeUndefined();
    expect(notes()[1]).toEqual({ id: noteId, mockupId: "mock-1", box, note: "New", kind: "mockup", author: "human", resolved: false });
  });

  it("waits until the editor has loaded what Claude just wrote, and keeps it", async () => {
    const { file, state, notes } = fakeFile(design());
    state.disk = design({}, [existing, { ...existing, id: "ann-2", note: "By Claude" }]);
    setTimeout(() => (state.shown = state.disk), 80);
    await saveEdit(file, add);
    expect(notes().map((n) => n.note)).toEqual(["Old", "By Claude", "New"]);
  });

  it("changes, resolves and deletes a note", async () => {
    const { file, notes } = fakeFile(design());
    await saveEdit(file, { type: "changeNote", screenId: "garage", noteId: "ann-1", patch: { note: "Changed" }, drawn: { box: { ...box, x: 0 }, size, mockupId: "mock-1" } });
    await saveEdit(file, { type: "resolveNote", screenId: "garage", noteId: "ann-1", resolved: true });
    expect(notes()).toEqual([{ ...existing, note: "Changed", box: { ...box, x: 0 }, resolved: true }]);
    await saveEdit(file, { type: "deleteNote", screenId: "garage", noteId: "ann-1" });
    expect(notes()).toEqual([]);
  });

  it.each([
    ["the image changed", design({ mockupId: "mock-2" }, []), add, /another image/],
    ["the screen is gone", design({ id: "shop" }), add, /no screen "garage"/],
    ["the note is gone", design({}, []), { type: "deleteNote", screenId: "garage", noteId: "ann-1" } as Edit, /no note/],
    ["the file is broken", "{", add, /not valid JSON/],
  ])("explains it and changes nothing when %s", async (_, text, edit, message) => {
    const { file, state } = fakeFile(text);
    expect((await saveEdit(file, edit)).problem).toMatch(message);
    expect(state).toMatchObject({ shown: text, disk: text });
  });

  it("says so when VS Code can't save", async () => {
    const { file } = fakeFile(design(), { save: async () => false });
    expect((await saveEdit(file, add)).problem).toMatch(/couldn't be saved/);
  });
});

describe("a draft", () => {
  it("sends only what changed, so Claude's change to the rest stays", () => {
    const draft = draftOf(existing, "mock-1");
    expect(editOf("garage", draft, size)).toBeUndefined();
    expect(editOf("garage", { ...draft, note: " New text " }, size)).toEqual({ type: "changeNote", screenId: "garage", noteId: "ann-1", patch: { note: "New text" }, drawn: undefined });
    expect(editOf("garage", { ...draft, box: { ...box, w: 5 } }, size)).toMatchObject({ patch: {}, drawn: { box: { w: 5 }, mockupId: "mock-1" } });
  });

  it("has no box to move when its note is on an earlier image", () => {
    const draft = draftOf(existing, "mock-2");
    expect(draft).not.toHaveProperty("box");
    expect(needsNewBox(draft, "mock-2")).toBe(false);
  });

  it("needs a new box when the image was replaced", () => {
    const draft: Draft = { note: "", kind: "code", box, mockupId: "mock-1" };
    expect([needsNewBox(draft, "mock-1"), needsNewBox(draft, "mock-2")]).toEqual([false, true]);
  });
});

describe("a drawn box", () => {
  it("is in whole pixels, inside the image, in whichever direction it is drawn", () => {
    expect(boxBetween({ x: 300.4, y: 200.6 }, { x: 100.2, y: 50 }, size)).toEqual({ x: 100, y: 50, w: 200, h: 151 });
    expect(boxBetween({ x: -50, y: 700 }, { x: 2000, y: 900 }, size)).toEqual({ x: 0, y: 700, w: 1280, h: 20 });
  });

  it("is checked when typed", () => {
    expect(boxProblem(middleBox(size), size)).toBeUndefined();
    expect(boxProblem({ ...box, x: NaN }, size)).toMatch(/all four/);
    expect(boxProblem({ ...box, w: 0 }, size)).toMatch(/width/);
    expect(boxProblem({ ...box, x: 1270 }, size)).toMatch(/outside/);
  });
});
