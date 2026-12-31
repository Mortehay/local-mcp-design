import { DesignError, parseDesign } from "@dsgn/core/design";
import { parseSettings } from "@dsgn/core/settings";
import { describe, expect, it } from "vitest";
import type { Edit } from "../src/messages";
import { instructionFor } from "../src/instruction";
import { type OpenFile, saveEdit as saveIn } from "../src/save";
import { type Draft, draftOf, editOf, needsNewBox } from "../src/webview/drafts";
import { boxBetween, boxProblem, middleBox } from "../src/webview/geometry";

const size = { width: 1280, height: 720 };
const box = { x: 10, y: 20, w: 30, h: 40 };
const existing = { id: "ann-1", mockupId: "mock-1", box, note: "Old", kind: "code" as const, author: "llm" as const, resolved: false };
const design = (over = {}, annotations: object[] = [existing]) =>
  JSON.stringify({ version: "0.1.0", name: "App", viewport: size, screens: [{ id: "garage", title: "Garage", mockupId: "mock-1", mockupPath: "a.png", annotations, ...over }] });
const add: Edit = { type: "addNote", screenId: "garage", note: "New", kind: "mockup", drawn: { box, size, mockupId: "mock-1" } };

/** A project where only b.png can be used as a new image. */
const projectWith = (env = "") => ({
  settings: async () => parseSettings(env),
  checkMockup: async (path: string) => {
    if (path !== "b.png") throw new DesignError("no image");
  },
});
const saveEdit = (file: OpenFile, edit: Edit, env?: string) => saveIn(file, edit, projectWith(env));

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

describe("managing screens", () => {
  const screenId = "garage";
  const screenOf = (text: string) => parseDesign(text).screens[0]!;

  it("creates a design only in an empty file", async () => {
    const create: Edit = { type: "createDesign", name: "Shop", viewport: size };
    const empty = fakeFile("\n");
    await saveEdit(empty.file, create);
    expect(parseDesign(empty.state.disk)).toEqual({ version: "0.1.0", name: "Shop", viewport: size, screens: [] });
    const used = fakeFile(design());
    expect((await saveEdit(used.file, create)).problem).toMatch(/isn't empty/);
    expect(used.state.disk).toBe(design());
  });

  it("adds a draft screen and refuses an id that is taken", async () => {
    const { file, state } = fakeFile(design());
    await saveEdit(file, { type: "addScreen", id: "shop", title: "Shop" });
    expect(parseDesign(state.disk).screens[1]).toMatchObject({ id: "shop", title: "Shop", status: "draft" });
    expect((await saveEdit(file, { type: "addScreen", id: "shop", title: "Again" })).problem).toMatch(/already a screen/);
  });

  it("replaces a mockup by the server's rules, and only with a usable image", async () => {
    const { file, state } = fakeFile(design({ status: "approved", approvedBy: "human", prompt: "First" }));
    expect((await saveEdit(file, { type: "updateScreen", screenId, patch: { mockupPath: "gone.png" } })).problem).toBe("no image");
    await saveEdit(file, { type: "updateScreen", screenId, patch: { mockupPath: "b.png" } });
    expect(screenOf(state.disk)).toMatchObject({ status: "draft", mockupId: "mock-2", mockupPath: "b.png", previousMockups: [{ id: "mock-1", mockupPath: "a.png", prompt: "First" }] });
    expect(screenOf(state.disk)).not.toHaveProperty("approvedBy");
  });

  it.each([["", true], ["DSGN_APPROVAL=human", true], ["DSGN_APPROVAL=claude", false], ["DSGN_APPROVAL=nobody", false]])("approves as the owner with %j: %s", async (env, allowed) => {
    const { file, state } = fakeFile(design());
    const { problem } = await saveEdit(file, { type: "setStatus", screenId, status: "approved", seenMockup: screenOf(design()).mockupId }, env);
    expect(problem === undefined).toBe(allowed);
    expect(screenOf(state.disk)).toMatchObject(allowed ? { status: "approved", approvedBy: "human" } : { status: "draft" });
  });
});

it("doesn't approve an image the owner hasn't seen", async () => {
  const text = design({ mockupId: "mock-2", previousMockups: [{ id: "mock-1", mockupPath: "a.png" }], mockupPath: "b.png" });
  const { file, state } = fakeFile(text);
  expect((await saveEdit(file, { type: "setStatus", screenId: "garage", status: "approved", seenMockup: "mock-1" })).problem).toMatch(/has just changed/);
  expect(state.disk).toBe(text);
});

it("writes an instruction with everything Claude needs to start", () => {
  const open = { ...existing, id: "ann-2", kind: "mockup" as const, note: "Coin icon\non one line" };
  const [screen] = parseDesign(design({ mockupId: "mock-2", previousMockups: [{ id: "mock-1", mockupPath: "a.png" }], mockupPath: "./b.png", pen: { file: "../ui/app.pen", frame: "Ab1" }, codeTarget: { component: "Garage.tsx" } }, [
    { ...existing, mockupId: "mock-2", note: "Glow" }, open, { ...existing, id: "ann-3", note: "Done", resolved: true },
  ])).screens;
  expect(instructionFor("design/app.dsgn", screen!)).toBe(`Work on the screen "Garage" (id garage) in design/app.dsgn with the dsgn tools.
First call get_workflow and follow it, then call get_screen for the latest state.

Status: draft. It must be approved before you write its code.
Mockup: design/b.png
Drawn in Pencil: ui/app.pen, frame Ab1
Component: Garage.tsx

Open code notes, to change in the code:
- ann-1 (x 10, y 20, 30 x 40): Glow

Open mockup notes, to change in the next image:
- ann-2 (x 10, y 20, 30 x 40, drawn on the earlier image mock-1): Coin icon
  on one line
`);
});
