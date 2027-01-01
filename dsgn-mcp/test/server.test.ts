import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, beforeEach, expect, it } from "vitest";

const server = fileURLToPath(new URL("../dist/server.js", import.meta.url));
let root: string;
let client: Client;
const strayOutput: Error[] = [];

async function connect(): Promise<Client> {
  const client = new Client({ name: "test", version: "0" });
  client.onerror = (e) => strayOutput.push(e);
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], cwd: root, stderr: "ignore" }));
  return client;
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "dsgn-"));
  await fs.cp(new URL("../example", import.meta.url), path.join(root, "design"), { recursive: true });
  client = await connect();
});
afterEach(async () => {
  await client.close();
  expect(strayOutput.splice(0)).toEqual([]);
});

async function call(name: string, args: Record<string, unknown>, from = client) {
  const { content, isError } = await from.callTool({ name, arguments: args });
  const text = (content as { text: string }[])[0]!.text;
  expect(text).not.toContain(root);
  return { text, isError: isError ?? false, data: () => JSON.parse(text) };
}

it("offers its tools and says how to use them", async () => {
  expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual([
    "add_annotation", "create_design", "create_screen", "delete_screen", "get_screen", "get_workflow", "list_screens", "resolve_annotation", "set_status", "update_screen",
  ]);
  expect(client.getInstructions()).toMatch(/relative to the project/);
});

it("creates a design and lists it as empty", async () => {
  const made = await call("create_design", { file: "ui/shop.dsgn", name: "Shop", viewport: { width: 1920, height: 1088 } });
  expect(made.isError).toBe(false);
  expect((await call("list_screens", { file: "ui/shop.dsgn" })).data()).toEqual({ name: "Shop", viewport: { width: 1920, height: 1088 }, screens: [] });
  expect(await call("create_design", { file: "ui/shop.dsgn", name: "Again", viewport: { width: 1, height: 1 } })).toMatchObject({ isError: true, text: expect.stringMatching(/already exists/) });
});

it("lists screens with their open notes and mockup", async () => {
  expect((await call("list_screens", { file: "design/example.dsgn" })).data().screens).toEqual([{
    id: "garage-main", title: "Main Garage", status: "draft", openCodeNotes: 1, openMockupNotes: 1, mockup: "design/assets/garage-main-1.webp",
  }]);
});

it("gives one screen with its image size", async () => {
  const answer = (await call("get_screen", { file: "design/example.dsgn", screenId: "garage-main" })).data();
  expect(answer.screen.annotations).toHaveLength(2);
  expect(answer.mockup).toEqual({ path: "design/assets/garage-main-1.webp", exists: true, size: { width: 1280, height: 720 } });
});

it("explains problems and keeps working", async () => {
  await fs.writeFile(path.join(root, "bad.dsgn"), "{");
  expect(await call("list_screens", { file: "bad.dsgn" })).toMatchObject({ isError: true, text: expect.stringMatching(/not valid JSON/) });
  expect(await call("list_screens", { file: "../x.dsgn" })).toMatchObject({ isError: true, text: expect.stringMatching(/outside the project/) });
  expect(await call("get_screen", { file: "design/example.dsgn", screenId: "shop" })).toMatchObject({ isError: true, text: expect.stringMatching(/garage-main/) });
  expect((await call("list_screens", { file: "design/example.dsgn" })).isError).toBe(false);
});

const example = { file: "design/example.dsgn", screenId: "garage-main" };
const onDisk = async () => JSON.parse(await fs.readFile(path.join(root, example.file), "utf8"));
const secondImage = () => fs.copyFile(path.join(root, "design/assets/garage-main-1.webp"), path.join(root, "design/assets/garage-main-2.webp"));

it("adds a draft screen, with or without an image", async () => {
  const shop = (await call("create_screen", { file: example.file, screen: { id: "shop", title: "Shop", prompt: "A shop" } })).data().screen;
  expect(shop).toEqual({ id: "shop", title: "Shop", prompt: "A shop", status: "draft", previousMockups: [], annotations: [] });
  const map = (await call("create_screen", { file: example.file, screen: { id: "map", title: "Map", mockupPath: "./assets/garage-main-1.webp" } })).data().screen;
  expect(map).toMatchObject({ mockupId: "mock-1", status: "draft" });
  expect((await onDisk()).screens.map((s: { id: string }) => s.id)).toEqual(["garage-main", "shop", "map"]);
});

it("keeps the earlier image and its notes when the mockup is replaced", async () => {
  await secondImage();
  const { screen } = (await call("update_screen", { ...example, patch: { mockupPath: "./assets/garage-main-2.webp", prompt: "Second", generator: "gemini" } })).data();
  expect(screen).toMatchObject({
    status: "draft", mockupId: "mock-2", mockupPath: "./assets/garage-main-2.webp", prompt: "Second", generator: "gemini",
    previousMockups: [{ id: "mock-1", mockupPath: "./assets/garage-main-1.webp", generator: "forge", prompt: expect.stringContaining("dark-fantasy") }],
  });
  expect(screen.annotations.map((a: { mockupId: string }) => a.mockupId)).toEqual(["mock-1", "mock-1"]);
  expect((await call("list_screens", { file: example.file })).data().screens[0]).toMatchObject({ openCodeNotes: 1, openMockupNotes: 1 });
});

it("adds a note to the current mockup", async () => {
  const { annotation } = (await call("add_annotation", { ...example, box: { x: 1180, y: 620, w: 100, h: 100 }, note: "Rounder" })).data();
  expect(annotation).toEqual({ id: expect.stringMatching(/^ann-[a-z0-9]+$/), mockupId: "mock-1", box: { x: 1180, y: 620, w: 100, h: 100 }, note: "Rounder", kind: "code", author: "llm", resolved: false });
  expect((await onDisk()).screens[0].annotations.at(-1)).toEqual(annotation);
});

it("checks a box against the viewport when there is no image", async () => {
  await call("create_screen", { file: example.file, screen: { id: "shop", title: "Shop" } });
  const add = (w: number) => call("add_annotation", { file: example.file, screenId: "shop", box: { x: 0, y: 0, w, h: 720 }, note: "Header", kind: "mockup", author: "human" });
  expect((await add(1280)).data().annotation).not.toHaveProperty("mockupId");
  expect(await add(1281)).toMatchObject({ isError: true, text: expect.stringMatching(/viewport, which is 1280x720/) });
});

it("resolves and reopens a note, and deletes a screen but not its image", async () => {
  expect((await call("resolve_annotation", { ...example, annotationId: "ann-1", resolved: true })).data().screen).toMatchObject({ openCodeNotes: 0, openMockupNotes: 1 });
  expect((await call("resolve_annotation", { ...example, annotationId: "ann-1", resolved: false })).data().screen).toMatchObject({ openCodeNotes: 1 });
  expect((await call("delete_screen", example)).data()).toEqual({ deleted: "garage-main", remaining: [] });
  expect(await fs.readdir(path.join(root, "design/assets"))).toEqual(["garage-main-1.webp"]);
});

it("loses nothing when two servers get many changes at once", async () => {
  const other = await connect();
  const answers = await Promise.all([client, other].flatMap((from) =>
    Array.from({ length: 40 }, (_, i) => call("add_annotation", { ...example, box: { x: i, y: 0, w: 1, h: 1 }, note: `Note ${i}` }, from))));
  await other.close();
  expect(answers.filter((a) => a.isError)).toEqual([]);
  const { annotations } = (await onDisk()).screens[0];
  expect(new Set(annotations.map((a: { id: string }) => a.id)).size).toBe(82);
  expect((await fs.readdir(path.join(root, "design"))).sort()).toEqual(["assets", "example.dsgn"]);
});

it("refuses bad changes and leaves the file as it was", async () => {
  await fs.writeFile(path.join(root, "design/bad.png"), "not an image");
  const before = await fs.readFile(path.join(root, example.file), "utf8");
  const update = (patch: object) => call("update_screen", { ...example, patch });
  const refused: [Promise<{ text: string; isError: boolean }>, RegExp][] = [
    [call("create_screen", { file: example.file, screen: { id: "garage-main", title: "Again" } }), /already a screen/],
    [call("create_screen", { file: example.file, screen: { id: "shop", title: "Shop", status: "approved" } }), /status/],
    [update({ status: "approved" }), /status/],
    [update({}), /at least one field/],
    [update({ mockupPath: "./assets/missing.png" }), /design\/assets\/missing\.png.*no image/],
    [update({ mockupPath: "bad.png" }), /can't be read as an image/],
    [update({ mockupPath: "../../outside.png" }), /outside the project/],
    [update({ mockupPath: "/etc/hostname" }), /relative to the \.dsgn file/],
    [call("add_annotation", { ...example, box: { x: 1200, y: 0, w: 100, h: 10 }, note: "Too far" }), /image, which is 1280x720/],
    [call("resolve_annotation", { ...example, annotationId: "ann-9", resolved: true }), /ann-1, ann-2/],
    [call("delete_screen", { file: example.file, screenId: "shop" }), /garage-main/],
  ];
  for (const [answer, message] of refused) expect(await answer).toMatchObject({ isError: true, text: expect.stringMatching(message) });
  expect(await fs.readFile(path.join(root, example.file), "utf8")).toBe(before);
});

const env = (text: string) => fs.writeFile(path.join(root, ".env"), text);
const status = (status: string) => call("set_status", { ...example, status });

it("follows the settings as they are at each call, without a restart", async () => {
  expect((await call("get_workflow", {})).data()).toMatchObject({ settings: { imageFlow: "forge", forgeConcept: null, approval: "both" }, youMayApprove: true });
  await env("DSGN_IMAGE_FLOW=manual\nDSGN_APPROVAL=human\n");
  const manual = (await call("get_workflow", {})).data();
  expect(manual).toMatchObject({ settings: { imageFlow: "manual", approval: "human" }, youMayApprove: false });
  expect(manual).not.toHaveProperty("withForge");
  expect(await status("approved")).toMatchObject({ isError: true, text: expect.stringMatching(/Only the owner/) });
  expect((await onDisk()).screens[0].status).toBe("draft");
  await env("DSGN_APPROVAL=claude");
  expect((await status("approved")).data()).toMatchObject({ status: "approved", approvedBy: "llm", warning: expect.stringMatching(/1 open mockup note/) });
});

it("tells Claude which connection to use and what to avoid in Forge", async () => {
  await env("DSGN_IMAGE_FLOW=gemini");
  const gemini = (await call("get_workflow", {})).text;
  expect(gemini).toMatch(/MCP server named gemini.*isn't connected.*say so/);
  await env("DSGN_FORGE_CONCEPT=flat-vector");
  const { withForge } = (await call("get_workflow", {})).data();
  expect(withForge.join(" ")).toMatch(/expand_prompt.*concept flat-vector.*asset_review/);
});

it("allows draft, approved, implemented in that order only", async () => {
  expect(await status("implemented")).toMatchObject({ isError: true, text: expect.stringMatching(/must be approved/) });
  await status("approved");
  expect((await status("implemented")).data()).toEqual({ screenId: "garage-main", status: "implemented", approvedBy: "llm" });
  await env("DSGN_APPROVAL=human");
  expect((await status("approved")).isError).toBe(true);
  expect((await status("draft")).data()).toEqual({ screenId: "garage-main", status: "draft" });
  expect((await onDisk()).screens[0]).not.toHaveProperty("approvedBy");
});

it("refuses to approve while a setting is wrong, and never shows other values", async () => {
  await env("API_KEY=s3cret-one\nDSGN_APROVAL=human\nDSGN_IMAGE_FLOW=s3cret two\nPASSWORD='s3cret-three'\n");
  for (const answer of [await call("get_workflow", {}), await status("approved")]) {
    expect(answer.isError).toBe(true);
    expect(answer.text).toMatch(/DSGN_APROVAL is not a setting/);
    expect(answer.text).toMatch(/DSGN_IMAGE_FLOW must be manual, ask/);
    expect(answer.text).not.toMatch(/s3cret|API_KEY|PASSWORD/);
  }
  expect((await onDisk()).screens[0].status).toBe("draft");
  expect((await status("draft")).isError).toBe(false);
});

it("links a screen to the Pencil frame its image was exported from", async () => {
  await secondImage();
  const pen = (frame: string) => ({ file: "./app.pen", frame });
  await fs.writeFile(path.join(root, "design/app.pen"), JSON.stringify({ children: [{ type: "page", id: "p1", children: [{ type: "frame", id: "Ab1", name: "Garage" }] }] }));
  const before = await onDisk();
  expect(await call("update_screen", { ...example, patch: { mockupPath: "./assets/garage-main-2.webp", pen: pen("garage") } })).toMatchObject({ isError: true, text: expect.stringMatching(/Ab1 \(Garage\)/) });
  expect(await call("create_screen", { file: example.file, screen: { id: "shop", title: "Shop", pen: { file: "./gone.pen", frame: "x" } } })).toMatchObject({ isError: true, text: "There is no file design/gone.pen." });
  expect(await onDisk()).toEqual(before);

  await call("update_screen", { ...example, patch: { mockupPath: "./assets/garage-main-2.webp", generator: "pencil", pen: pen("Ab1") } });
  const { screen, penFrame } = (await call("get_screen", example)).data();
  expect(screen).toMatchObject({ mockupId: "mock-2", status: "draft", pen: pen("Ab1") });
  expect(penFrame).toEqual({ path: "design/app.pen", frame: "Ab1", name: "Garage" });
});

it("suggests the path when an image is given from the project's folder", async () => {
  await secondImage();
  const before = await onDisk();
  const suggestion = { isError: true, text: expect.stringContaining('mockupPath is relative to the .dsgn file. Use "assets/garage-main-2.webp".') };
  expect(await call("update_screen", { ...example, patch: { mockupPath: "design/assets/garage-main-2.webp" } })).toMatchObject(suggestion);
  expect(await call("create_screen", { file: example.file, screen: { id: "shop", title: "Shop", mockupPath: "design/assets/garage-main-2.webp" } })).toMatchObject(suggestion);
  const unknown = await call("update_screen", { ...example, patch: { mockupPath: "design/assets/none.webp" } });
  expect(unknown.isError).toBe(true);
  expect(unknown.text).not.toMatch(/Use "/);
  expect(await onDisk()).toEqual(before);

  await call("create_design", { file: "ui/deep/shop.dsgn", name: "Shop", viewport: { width: 1280, height: 720 } });
  const mockupPath = "../../design/assets/garage-main-2.webp";
  const shop = { file: "ui/deep/shop.dsgn", screen: { id: "shop", title: "Shop", mockupPath: "design/assets/garage-main-2.webp" } };
  expect((await call("create_screen", shop)).text).toContain(`Use "${mockupPath}".`);
  expect((await call("create_screen", { ...shop, screen: { ...shop.screen, mockupPath } })).isError).toBe(false);
});

it("says which fields a change erased, with their old values", async () => {
  await secondImage();
  await call("update_screen", { ...example, patch: { codeTarget: { component: "src/Garage.tsx", layoutNotes: "Grid" } } });
  const answer = (await call("update_screen", { ...example, patch: { mockupPath: "assets/garage-main-2.webp", prompt: null, codeTarget: null } })).data();
  expect(answer.erased).toEqual({ codeTarget: { component: "src/Garage.tsx", layoutNotes: "Grid" } });
  expect(answer.warning).toMatch(/null/);
  await call("update_screen", { ...example, patch: { codeTarget: answer.erased.codeTarget } });
  expect((await onDisk()).screens[0].codeTarget).toEqual(answer.erased.codeTarget);
  const harmless = (await call("update_screen", { ...example, patch: { title: "Garage", prompt: null } })).data();
  expect(harmless).not.toHaveProperty("erased");
  expect(harmless).not.toHaveProperty("warning");
});
