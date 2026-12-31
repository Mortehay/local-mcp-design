import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { parseSettings } from "@dsgn/core/settings";
import { viewOf } from "../src/view";

const around = (env = "") => ({ findImage: async (path: string) => ({ path, src: `webview:${path}` }), findFrame: async ({ file, frame }: { file: string; frame: string }) => ({ path: file, frame, name: `Frame ${frame}` }), settings: async () => parseSettings(env) });
const example = () => readFile(new URL("../../dsgn-mcp/example/example.dsgn", import.meta.url), "utf8");

it("gives the webview each screen with its open notes and image", async () => {
  expect(await viewOf(await example(), around())).toMatchObject({
    kind: "design",
    name: "Example App - Garage UI",
    screens: [{ id: "garage-main", openNotes: 2, image: { src: "webview:./assets/garage-main-1.webp" } }],
  });
});

it("has no image to look for when a screen has none", async () => {
  const text = JSON.stringify({ version: "0.1.0", name: "App", viewport: { width: 1, height: 1 }, screens: [{ id: "shop", title: "Shop" }] });
  expect(await viewOf(text, { ...around(), findImage: () => Promise.reject(new Error("not called")) })).toMatchObject({ screens: [{ image: null, openNotes: 0 }] });
});

it("tells an empty file from a broken one", async () => {
  expect(await viewOf(" \n", around())).toEqual({ kind: "empty" });
  expect(await viewOf("{", around())).toMatchObject({ kind: "invalid", problem: expect.stringMatching(/not valid JSON/) });
  expect(await viewOf('{"version":"0.1.0"}', around())).toMatchObject({ kind: "invalid", problem: expect.stringMatching(/viewport/) });
});

it.each([
  ["", { allowed: true }],
  ["DSGN_APPROVAL=human", { allowed: true }],
  ["DSGN_APPROVAL=claude", { allowed: false, reason: expect.stringMatching(/Only Claude/) }],
  ["DSGN_APROVAL=human", { allowed: false, reason: expect.stringMatching(/DSGN_APROVAL is not a setting/) }],
])("tells whether the owner may approve with %j", async (env, approval) => {
  expect(await viewOf(await example(), around(env))).toMatchObject({ kind: "design", approval });
});

it("finds the Pencil frame of each image", async () => {
  const pen = (frame: string) => ({ file: "./app.pen", frame });
  const screens = [
    { id: "garage", title: "Garage", mockupId: "mock-3", mockupPath: "c.png", pen: pen("c"), previousMockups: [{ id: "mock-1", mockupPath: "a.png", pen: pen("a") }, { id: "mock-2", mockupPath: "b.png" }] },
    { id: "shop", title: "Shop", pen: pen("s") },
  ];
  const text = JSON.stringify({ version: "0.1.0", name: "App", viewport: { width: 1, height: 1 }, screens });
  const found = (frame: string) => ({ path: "./app.pen", frame, name: `Frame ${frame}` });
  expect(await viewOf(text, around())).toMatchObject({ screens: [{ penFrames: { "mock-3": found("c"), "mock-1": found("a") } }, { penFrames: { "": found("s") } }] });
});
