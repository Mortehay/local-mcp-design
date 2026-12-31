import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { viewOf } from "../src/view";

const image = async (path: string) => ({ path, src: `webview:${path}` });
const example = () => readFile(new URL("../../dsgn-mcp/example/example.dsgn", import.meta.url), "utf8");

it("gives the webview each screen with its open notes and image", async () => {
  expect(await viewOf(await example(), image)).toMatchObject({
    kind: "design",
    name: "Example App - Garage UI",
    screens: [{ id: "garage-main", openNotes: 2, image: { src: "webview:./assets/garage-main-1.webp" } }],
  });
});

it("has no image to look for when a screen has none", async () => {
  const text = JSON.stringify({ version: "0.1.0", name: "App", viewport: { width: 1, height: 1 }, screens: [{ id: "shop", title: "Shop" }] });
  expect(await viewOf(text, () => Promise.reject(new Error("not called")))).toMatchObject({ screens: [{ image: null, openNotes: 0 }] });
});

it("tells an empty file from a broken one", async () => {
  expect(await viewOf(" \n", image)).toEqual({ kind: "empty" });
  expect(await viewOf("{", image)).toMatchObject({ kind: "invalid", problem: expect.stringMatching(/not valid JSON/) });
  expect(await viewOf('{"version":"0.1.0"}', image)).toMatchObject({ kind: "invalid", problem: expect.stringMatching(/viewport/) });
});
