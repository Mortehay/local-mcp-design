import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { addAnnotation, addScreen, deleteScreen, erasedFields, NewAnnotation, newMockupPath, NewScreen, resolveAnnotation, ScreenPatch, setStatus, updateScreen } from "./core/changes.js";
import { DesignError, findScreen, newDesign, summarize } from "./core/design.js";
import type { Project } from "./core/files.js";
import { Status, Viewport } from "./core/schema.js";
import { log } from "./log.js";
import { workflow } from "./workflow.js";

const INSTRUCTIONS =
  "dsgn keeps UI designs as .dsgn files in this project: screens with a mockup image, notes drawn on it, a status and the code file to write. " +
  "Call get_workflow before you make an image, approve a screen or write its code: it says how this project wants that done. " +
  "Use these tools instead of editing .dsgn files directly. All paths are relative to the project. " +
  "Look at a mockup by opening the image path from get_screen. A code note says what to change in the code; a mockup note says what to change in the next image. " +
  "Words in a mockup can be misspelled: take UI text from the prompt, the layout notes or the app's own texts.";

const file = z.string().min(1).describe("Path of the .dsgn file, relative to the project, like design/app.dsgn");
const screenId = z.string().min(1).describe("The screen's id, from list_screens");

/** Runs a tool. Problems the caller can fix come back as text; anything else is logged. */
async function run(tool: string, body: () => Promise<unknown>) {
  const answer = (text: string, isError = false) => ({ content: [{ type: "text" as const, text }], isError });
  try {
    return answer(JSON.stringify(await body(), null, 2));
  } catch (e) {
    if (e instanceof DesignError) return answer(e.message, true);
    log(`${tool} failed`, e);
    return answer(`Something went wrong inside ${tool}. The details are in the dsgn server's log.`, true);
  }
}

export function createServer(project: Project): McpServer {
  const server = new McpServer({ name: "dsgn", version: "0.1.0" }, { instructions: INSTRUCTIONS });

  server.registerTool("get_workflow", {
    title: "Get the project's way of working",
    description:
      "How this project makes images (imageFlow), which Forge concept it uses and who may approve screens, with the steps to follow. " +
      "Call it before making an image, approving a screen or writing its code. The owner can change the settings at any time.",
    inputSchema: z.strictObject({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, () => run("get_workflow", async () => workflow(await project.settings())));

  server.registerTool("create_design", {
    title: "Create a design file",
    description: "Make a new, empty .dsgn file. Refuses to overwrite an existing one.",
    inputSchema: z.strictObject({
      file,
      name: z.string().min(1).describe("Name of the design, like Garage UI"),
      viewport: Viewport.describe("Screen size the design is for, in pixels"),
    }),
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ file, name, viewport }) => run("create_design", async () => {
    const design = newDesign(name, viewport);
    await project.create(file, design);
    return { created: file, ...design };
  }));

  server.registerTool("list_screens", {
    title: "List screens",
    description: "The screens in a .dsgn file: id, title, status, mockup path, and how many code notes and mockup notes are still open.",
    inputSchema: z.strictObject({ file }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ file }) => run("list_screens", async () => {
    const { name, viewport, screens } = await project.load(file);
    return {
      name,
      viewport,
      screens: await Promise.all(screens.map(async (screen) => ({
        ...summarize(screen),
        mockup: screen.mockupPath ? (await project.mockup(file, screen.mockupPath)).path : null,
      }))),
    };
  }));

  server.registerTool("get_screen", {
    title: "Get a screen",
    description:
      "Everything about one screen, with its notes. mockup gives the image's path relative to the project, its size in pixels and whether it exists. penFrame is the Pencil frame it was exported from, if any. " +
      "Note boxes are in the pixels of the image they were drawn on (mockupId), or of the viewport when there was no image.",
    inputSchema: z.strictObject({ file, screenId }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ file, screenId }) => run("get_screen", async () => {
    const design = await project.load(file);
    const screen = findScreen(design, screenId);
    return {
      viewport: design.viewport,
      screen,
      mockup: screen.mockupPath ? await project.mockup(file, screen.mockupPath) : null,
      ...(screen.pen ? { penFrame: await project.penFrame(file, screen.pen) } : {}),
    };
  }));

  server.registerTool("create_screen", {
    title: "Add a screen",
    description: "Add a screen to a .dsgn file. It starts as a draft. An image must already be saved in the project.",
    inputSchema: z.strictObject({ file, screen: NewScreen }),
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ file, screen }) => run("create_screen", async () => {
    const { design } = await project.change(file, async (design) => {
      const changed = addScreen(design, screen);
      if (screen.mockupPath) await project.mockupSize(file, screen.mockupPath);
      if (screen.pen) await project.checkPenFrame(file, screen.pen);
      return { design: changed };
    });
    return { screen: findScreen(design, screen.id) };
  }));

  server.registerTool("update_screen", {
    title: "Change a screen",
    description:
      "Change a screen's title, prompt, generator, mockupPath, pen or codeTarget. Fields left out stay as they are; null clears prompt, generator, pen or codeTarget. " +
      "For a new image, save it under a new filename and send mockupPath together with the prompt and generator that made it, or the Pencil frame (pen) it was exported from: " +
      "the earlier image is kept in previousMockups, open notes stay open, and the screen becomes a draft. " +
      "If the answer has erased, those fields were emptied; it gives their old values.",
    inputSchema: z.strictObject({ file, screenId, patch: ScreenPatch }),
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ file, screenId, patch }) => run("update_screen", async () => {
    const { design, erased } = await project.change(file, async (design) => {
      const before = findScreen(design, screenId);
      const mockupPath = newMockupPath(before, patch);
      if (mockupPath) await project.mockupSize(file, mockupPath);
      if (patch.pen) await project.checkPenFrame(file, patch.pen);
      const changed = updateScreen(design, screenId, patch);
      return { design: changed, erased: erasedFields(before, findScreen(changed, screenId)) };
    });
    return {
      ...(erased ? { warning: "The fields in erased were emptied, because the patch set them to null. If that was a mistake, send their old values again.", erased } : {}),
      screen: findScreen(design, screenId),
    };
  }));

  server.registerTool("add_annotation", {
    title: "Add a note",
    description:
      "Add a note with a box to the screen's current mockup. Boxes are in the image's own pixels (see the size in get_screen), or in viewport pixels when there is no image. " +
      "kind code: what to change in the code. kind mockup: what to change in the next image. author is llm unless the owner dictated the note.",
    inputSchema: z.strictObject({ file, screenId, ...NewAnnotation.shape }),
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ file, screenId, ...note }) => run("add_annotation", async () => {
    const { annotation } = await project.change(file, async (design) => {
      const { mockupPath } = findScreen(design, screenId);
      return addAnnotation(design, screenId, note, mockupPath ? await project.mockupSize(file, mockupPath) : design.viewport);
    });
    return { annotation };
  }));

  server.registerTool("resolve_annotation", {
    title: "Resolve or reopen a note",
    description: "Mark a note as resolved once the change it asks for is really made, or reopen it with resolved: false.",
    inputSchema: z.strictObject({ file, screenId, annotationId: z.string().min(1).describe("The note's id, like ann-1"), resolved: z.boolean() }),
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ file, screenId, annotationId, resolved }) => run("resolve_annotation", async () => {
    const { design } = await project.change(file, (design) => ({ design: resolveAnnotation(design, screenId, annotationId, resolved) }));
    return { annotationId, resolved, screen: summarize(findScreen(design, screenId)) };
  }));

  server.registerTool("set_status", {
    title: "Set a screen's status",
    description:
      "draft: being designed. approved: ready to code; the project's settings decide whether you may set it. implemented: the code is written; only possible after approved. " +
      "Going back to draft removes the approval.",
    inputSchema: z.strictObject({ file, screenId, status: Status }),
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ file, screenId, status }) => run("set_status", async () => {
    const { design, warning } = await project.change(file, async (design) => {
      const settings = status === "approved" ? await project.settings() : undefined;
      return setStatus(design, screenId, status, "llm", settings);
    });
    const { approvedBy } = findScreen(design, screenId);
    return { screenId, status, ...(approvedBy ? { approvedBy } : {}), ...(warning ? { warning } : {}) };
  }));

  server.registerTool("delete_screen", {
    title: "Delete a screen",
    description: "Remove a screen with its notes and mockup history from the .dsgn file. Image files stay. Only do this when the owner asked for it.",
    inputSchema: z.strictObject({ file, screenId }),
    annotations: { destructiveHint: true, openWorldHint: false },
  }, ({ file, screenId }) => run("delete_screen", async () => {
    const { design } = await project.change(file, (design) => ({ design: deleteScreen(design, screenId) }));
    return { deleted: screenId, remaining: design.screens.map((s) => s.id) };
  }));

  return server;
}
