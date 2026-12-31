import { describe, expect, it } from "vitest";
import { addScreen, setStatus } from "../src/core/changes.js";
import { newDesign } from "../src/core/design.js";
import { mayApprove, parseSettings } from "../src/core/settings.js";

const defaults = { imageFlow: "forge", forgeConcept: null, approval: "both" };

describe("settings", () => {
  it.each([
    ["nothing", "", {}],
    ["empty values", "DSGN_APPROVAL=\nDSGN_FORGE_CONCEPT= # none yet", {}],
    ["plain values", "DSGN_IMAGE_FLOW=forge-assets\nDSGN_FORGE_CONCEPT=flat-vector\nDSGN_APPROVAL=human", { imageFlow: "forge-assets", forgeConcept: "flat-vector", approval: "human" }],
    ["quotes, export, comments and Windows line ends", "export DSGN_APPROVAL=\"human\" # me\r\nDSGN_IMAGE_FLOW = 'ask'\r\n", { imageFlow: "ask", approval: "human" }],
    ["the last of two lines", "DSGN_APPROVAL=human\nDSGN_APPROVAL=claude", { approval: "claude" }],
    ["no commented or look-alike lines", "#DSGN_APPROVAL=human\nMY_DSGN_APPROVAL=human\ndsgn_approval=human", {}],
  ])("reads %s", (_, env, expected) => {
    expect(parseSettings(env)).toEqual({ ...defaults, ...expected });
  });

  it.each([
    ["DSGN_APPROVAL=me", /DSGN_APPROVAL must be one of human, claude, both/],
    ["DSGN_APPROVAL=Human", /DSGN_APPROVAL/],
    ["DSGN_IMAGE_FLOW=http://192.168.0.217:8765/mcp", /name of a generator in \.mcp\.json/],
    ["DSGN_FORGE_CONCEPT=Flat Vector", /DSGN_FORGE_CONCEPT/],
    ["DSGN_APROVAL=human", /DSGN_APROVAL is not a setting/],
  ])("refuses %s", (env, message) => {
    expect(() => parseSettings(env)).toThrow(message);
  });

  it.each([["human", true, false], ["claude", false, true], ["both", true, true]])("with %s: human %s, llm %s", (approval, human, llm) => {
    const settings = parseSettings(`DSGN_APPROVAL=${approval}`);
    expect([mayApprove(settings, "human"), mayApprove(settings, "llm")]).toEqual([human, llm]);
  });
});

describe("approving", () => {
  const design = addScreen(newDesign("App", { width: 1, height: 1 }), { id: "garage", title: "Garage" });
  const both = parseSettings("");

  it("records who approved, and approving again doesn't change it", () => {
    const approved = setStatus(design, "garage", "approved", "human", both).design;
    expect(approved.screens[0]).toMatchObject({ status: "approved", approvedBy: "human" });
    expect(setStatus(approved, "garage", "approved", "llm", both).design).toEqual(approved);
  });

  it("refuses the owner when only Claude may approve", () => {
    expect(() => setStatus(design, "garage", "approved", "human", parseSettings("DSGN_APPROVAL=claude"))).toThrow(/Only Claude/);
  });
});
