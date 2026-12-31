import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { findScreen, formatDesign, newDesign, parseDesign, summarize } from "../src/core/design.js";
import { Project } from "../src/core/files.js";

const example = () => fs.readFile(new URL("../example/example.dsgn", import.meta.url), "utf8");
const screen = (over = {}) => ({ id: "garage-main", title: "Garage", ...over });
const design = (...screens: object[]) => JSON.stringify({ version: "0.1.0", name: "App", viewport: { width: 1280, height: 720 }, screens });
const note = (over = {}) => ({ id: "ann-1", box: { x: 0, y: 0, w: 10, h: 10 }, note: "Bigger", author: "human", ...over });

describe("the file format", () => {
  it("writes the example back exactly as it was", async () => {
    const text = await example();
    expect(formatDesign(parseDesign(text))).toBe(text);
  });

  it("fills in what may be left out", () => {
    const [found] = parseDesign(design(screen({ annotations: [note()] }))).screens;
    expect(found).toMatchObject({ status: "draft", previousMockups: [], annotations: [{ kind: "code", resolved: false }] });
  });

  it.each([
    ["broken JSON", "{ nope", /not valid JSON/],
    ["an unknown field", design(screen({ colour: "red" })), /screens\[0\].*colour/],
    ["an unknown status", design(screen({ status: "done" })), /screens\[0\]\.status/],
    ["a negative box", design(screen({ annotations: [note({ box: { x: -1, y: 0, w: 1, h: 1 } })] })), /annotations\[0\]\.box\.x/],
    ["a repeated screen id", design(screen(), screen()), /"garage-main" is used more than once/],
    ["a repeated note id", design(screen({ annotations: [note(), note()] })), /"ann-1" is used more than once/],
    ["a repeated mockup id", design(screen({ mockupId: "mock-1", mockupPath: "b.png", previousMockups: [{ id: "mock-1", mockupPath: "a.png" }] })), /"mock-1" is used more than once/],
    ["a mockup without an id", design(screen({ mockupPath: "a.png" })), /must be set together/],
    ["a note on an unknown mockup", design(screen({ annotations: [note({ mockupId: "mock-9" })] })), /no mockup "mock-9"/],
    ["an approved screen nobody approved", design(screen({ status: "approved" })), /needs approvedBy/],
    ["an approved draft", design(screen({ approvedBy: "llm" })), /can't have approvedBy/],
    ["an absolute mockup path", design(screen({ mockupId: "mock-1", mockupPath: "/etc/a.png" })), /relative to the \.dsgn file/],
    ["a web address as mockup", design(screen({ mockupId: "mock-1", mockupPath: "https://example.com/a.png" })), /relative to the \.dsgn file/],
    ["a Pencil link to another kind of file", design(screen({ pen: { file: "app.json", frame: "a1" } })), /must be a \.pen file/],
    ["an absolute Pencil path", design(screen({ pen: { file: "/etc/app.pen", frame: "a1" } })), /relative to the \.dsgn file/],
    ["another version", design().replace("0.1.0", "9.0.0"), /version/],
  ])("refuses %s", (_, text, message) => {
    expect(() => parseDesign(text)).toThrow(message);
  });

  it("names the screens it has when one is missing", async () => {
    expect(() => findScreen(newDesign("App", { width: 1, height: 1 }), "shop")).toThrow(/no screens yet/);
    const found = parseDesign(await example());
    expect(() => findScreen(found, "shop")).toThrow(/garage-main/);
  });

  it("counts only open notes, by kind", () => {
    const notes = [note(), note({ id: "ann-2", resolved: true }), note({ id: "ann-3", kind: "mockup" })];
    expect(summarize(parseDesign(design(screen({ annotations: notes }))).screens[0]!)).toMatchObject({ openCodeNotes: 1, openMockupNotes: 1 });
  });
});

describe("files in a project", () => {
  let root: string;
  let outside: string;
  let project: Project;
  const empty = newDesign("App", { width: 1280, height: 720 });

  beforeEach(async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), "dsgn-"));
    root = path.join(base, "project");
    outside = path.join(base, "project-other");
    await Promise.all([fs.mkdir(root), fs.mkdir(outside)]);
    project = await Project.open(root);
  });

  it("creates a file in a new folder and reads it back", async () => {
    await project.create("design/app.dsgn", empty);
    expect(await project.load("design/app.dsgn")).toEqual(empty);
  });

  it("never overwrites when creating", async () => {
    await fs.writeFile(path.join(root, "app.dsgn"), "mine");
    await expect(project.create("app.dsgn", empty)).rejects.toThrow(/already exists/);
    expect(await fs.readFile(path.join(root, "app.dsgn"), "utf8")).toBe("mine");
  });

  const rename = (name: string) => (design: typeof empty) => ({ design: { ...design, name } });

  it("changes a file, keeps its permissions and leaves nothing behind", async () => {
    await project.create("app.dsgn", empty);
    await fs.chmod(path.join(root, "app.dsgn"), 0o640);
    await project.change("app.dsgn", rename("Renamed"));
    expect((await project.load("app.dsgn")).name).toBe("Renamed");
    expect((await fs.stat(path.join(root, "app.dsgn"))).mode & 0o777).toBe(0o640);
    expect(await fs.readdir(root)).toEqual(["app.dsgn"]);
  });

  it("keeps the old file when a change fails or gives an invalid design", async () => {
    await project.create("app.dsgn", empty);
    await expect(project.change("app.dsgn", rename(""))).rejects.toThrow(/name/);
    await expect(project.change("app.dsgn", () => { throw new Error("no"); })).rejects.toThrow("no");
    expect(await project.load("app.dsgn")).toEqual(empty);
    await project.change("app.dsgn", rename("Still works"));
    expect(await fs.readdir(root)).toEqual(["app.dsgn"]);
  });

  it("applies a change again when someone else wrote the file meanwhile", async () => {
    await project.create("app.dsgn", empty);
    let tries = 0;
    await project.change("app.dsgn", async (design) => {
      if (tries++ === 0) await fs.writeFile(path.join(root, "app.dsgn"), formatDesign({ ...empty, name: "Theirs" }));
      return { design: { ...design, viewport: { width: 640, height: 480 } } };
    });
    expect(await project.load("app.dsgn")).toMatchObject({ name: "Theirs", viewport: { width: 640 } });
    expect(tries).toBe(2);
  });

  it("gives up instead of overwriting when the file never stays still", async () => {
    await project.create("app.dsgn", empty);
    let tries = 0;
    await expect(project.change("app.dsgn", async (design) => {
      await fs.writeFile(path.join(root, "app.dsgn"), formatDesign({ ...empty, name: `Theirs ${++tries}` }));
      return { design: { ...design, name: "Mine" } };
    })).rejects.toThrow(/keeps being changed/);
    expect((await project.load("app.dsgn")).name).toBe(`Theirs ${tries}`);
  });

  it("takes over a lock that a stopped server left behind", async () => {
    await project.create("app.dsgn", empty);
    const lock = path.join(root, ".app.dsgn.lock");
    await fs.writeFile(lock, "");
    const longAgo = new Date(Date.now() - 60_000);
    await fs.utimes(lock, longAgo, longAgo);
    await project.change("app.dsgn", rename("Renamed"));
    expect(await fs.readdir(root)).toEqual(["app.dsgn"]);
  });

  it("says how to make a missing file", async () => {
    await expect(project.load("app.dsgn")).rejects.toThrow(/create_design/);
  });

  it("stays inside the project", async () => {
    await fs.writeFile(path.join(outside, "secret.dsgn"), formatDesign(empty));
    await fs.symlink(outside, path.join(root, "link"));
    await fs.symlink(path.join(outside, "secret.dsgn"), path.join(root, "secret.dsgn"));
    await fs.symlink(path.join(outside, "missing.dsgn"), path.join(root, "broken.dsgn"));
    for (const file of ["../project-other/secret.dsgn", "link/secret.dsgn", "secret.dsgn", path.join(root, "app.dsgn")]) {
      await expect(project.load(file), file).rejects.toThrow(/outside the project|relative to the project/);
    }
    await expect(project.create("link/new.dsgn", empty)).rejects.toThrow(/outside the project/);
    await expect(project.create("broken.dsgn", empty)).rejects.toThrow(/leads nowhere/);
    expect(await fs.readdir(outside)).toEqual(["secret.dsgn"]);
  });

  it("opens only .dsgn files, also through a symlink", async () => {
    await fs.writeFile(path.join(root, ".env"), "SECRET=1");
    await fs.symlink(path.join(root, ".env"), path.join(root, "env.dsgn"));
    await expect(project.load(".env")).rejects.toThrow(/not a \.dsgn file/);
    await expect(project.load("env.dsgn")).rejects.toThrow(/not a \.dsgn file/);
  });

  it("finds a mockup next to the design and reads its size", async () => {
    await fs.cp(new URL("../example", import.meta.url), path.join(root, "design"), { recursive: true });
    expect(await project.mockup("design/example.dsgn", "./assets/garage-main-1.webp")).toEqual({
      path: "design/assets/garage-main-1.webp", exists: true, size: { width: 1280, height: 720 },
    });
  });

  it("reports a missing, unreadable or outside mockup instead of failing", async () => {
    await fs.writeFile(path.join(root, "bad.png"), "not an image");
    expect(await project.mockup("app.dsgn", "gone.png")).toMatchObject({ exists: false, problem: expect.any(String) });
    expect(await project.mockup("app.dsgn", "bad.png")).toMatchObject({ exists: true, problem: expect.any(String) });
    expect(await project.mockup("app.dsgn", "../project-other/a.png")).toMatchObject({ exists: false, problem: expect.stringMatching(/outside/) });
  });

  describe("Pencil frames", () => {
    const pages = (...frames: object[]) => JSON.stringify({ version: "2.28", children: [{ type: "page", id: "p1", name: "Screens", children: frames }] });
    const frames = [
      { type: "frame", id: "a1", name: "Garage / One place", children: [{ type: "text", id: "t1", name: "Garage title" }] },
      { type: "frame", id: "b2", name: "Garage / Two cars" },
      { type: "frame", id: "c3" },
    ];
    const write = (text: string, name = "app.pen") => fs.writeFile(path.join(root, name), text);
    const problem = async (frame: string, file = "./app.pen") => (await project.penFrame("app.dsgn", { file, frame })).problem;

    it("finds a frame and its name at any depth", async () => {
      await write(pages(...frames));
      expect(await project.penFrame("app.dsgn", { file: "./app.pen", frame: "a1" })).toEqual({ path: "app.pen", frame: "a1", name: "Garage / One place" });
      expect(await project.penFrame("ui/app.dsgn", { file: "../app.pen", frame: "c3" })).toEqual({ path: "app.pen", frame: "c3" });
      expect(await problem("t1")).toBeUndefined();
    });

    it("lists the ids when it gets a name", async () => {
      await write(pages(...frames));
      expect(await problem("garage")).toBe('There is no frame with the id "garage" in app.pen. Frames with that in their name: a1 (Garage / One place), b2 (Garage / Two cars).');
      expect(await problem("shop")).toMatch(/Its frames: a1 .*, c3\.$/);
      await write(pages(...Array.from({ length: 30 }, (_, i) => ({ type: "frame", id: `f${i}` }))));
      expect(await problem("shop")).toMatch(/f9 and 20 more\.$/);
    });

    it("notices that the file changed", async () => {
      await write(pages(...frames));
      expect(await problem("a1")).toBeUndefined();
      await write(pages({ type: "frame", id: "new1" }));
      expect(await problem("a1")).toMatch(/Its frames: new1/);
    });

    it("reports a file that is missing, outside, broken or not a Pencil file", async () => {
      expect(await problem("a1")).toBe("There is no file app.pen.");
      expect(await problem("a1", "../project-other/app.pen")).toMatch(/outside the project/);
      await fs.writeFile(path.join(root, "secret.txt"), "{}");
      await fs.symlink(path.join(root, "secret.txt"), path.join(root, "link.pen"));
      expect(await problem("a1", "link.pen")).toMatch(/not a \.pen file/);
      for (const text of ["", "{", "[]", "null", '{"children":{}}']) {
        await write(text, "bad.pen");
        expect(await problem("a1", "bad.pen")).toBe("bad.pen can't be read as a Pencil file.");
      }
      await write('{"children":[null,1,{"id":7,"children":[{"id":"x"}]}]}', "odd.pen");
      expect(await problem("x", "odd.pen")).toBeUndefined();
    });

    it("copes with very deep nesting", async () => {
      await write(`{"children":[${'{"id":"x","children":['.repeat(5000)}{"id":"deep"}${"]}".repeat(5000)}]}`);
      expect(await problem("deep")).toBeUndefined();
    });
  });
});
