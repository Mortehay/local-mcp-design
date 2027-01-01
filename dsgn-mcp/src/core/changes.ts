import path from "node:path";
import { z } from "zod";
import { DesignError, findScreen } from "./design.js";
import { Annotation, Author, Box, CodeTarget, type Design, MockupPath, NoteKind, PenFrame, Screen, ScreenId, Status } from "./schema.js";
import { mayApprove, type Settings } from "./settings.js";

/** Every change returns a new design and leaves the one it was given alone. */

export const NewScreen = z.strictObject({
  id: ScreenId.describe("Lower-case with dashes, like garage-main"),
  title: Screen.shape.title,
  prompt: Screen.shape.prompt.describe("Prompt that made the image, or will make it"),
  generator: Screen.shape.generator.describe("What made the image, like forge or gemini"),
  mockupPath: MockupPath.optional().describe("An existing image, relative to the .dsgn file. Leave out when there is no image yet"),
  pen: PenFrame.optional().describe("The Pencil frame the image comes from: file relative to the .dsgn file, frame is its id"),
  codeTarget: CodeTarget.optional(),
});
export type NewScreen = z.infer<typeof NewScreen>;

export const ScreenPatch = z
  .strictObject({
    title: Screen.shape.title.optional(),
    prompt: z.string().nullable().optional().describe("With a new mockupPath: the prompt that made that image. Alone: corrects the current prompt"),
    generator: Screen.shape.generator.unwrap().nullable().optional().describe("What made the image, like forge or gemini"),
    mockupPath: MockupPath.optional().describe("A new image, relative to the .dsgn file. The current one moves to previousMockups and the screen becomes a draft"),
    pen: PenFrame.nullable().optional().describe("With a new mockupPath: the Pencil frame that image was exported from. Alone: corrects the current link. file is relative to the .dsgn file, frame is the frame's id"),
    codeTarget: z
      .strictObject({ component: z.string().nullable().optional(), layoutNotes: z.string().nullable().optional() })
      .nullable()
      .optional()
      .describe("Only the fields given are changed"),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), "give at least one field to change");
export type ScreenPatch = z.infer<typeof ScreenPatch>;

export const NewAnnotation = z.strictObject({
  box: Box,
  note: Annotation.shape.note,
  kind: NoteKind.default("code"),
  author: Author.default("llm"),
});
export type NewAnnotation = z.infer<typeof NewAnnotation>;

export interface Size { width: number; height: number }

function replaceScreen(design: Design, screen: Screen): Design {
  return { ...design, screens: design.screens.map((s) => (s.id === screen.id ? screen : s)) };
}

export function addScreen(design: Design, { mockupPath, ...fields }: NewScreen): Design {
  if (design.screens.some((s) => s.id === fields.id)) throw new DesignError(`There is already a screen "${fields.id}".`);
  const screen: Screen = { ...fields, status: "draft", previousMockups: [], annotations: [] };
  return { ...design, screens: [...design.screens, mockupPath ? replaceMockup(screen, { mockupPath, prompt: fields.prompt, generator: fields.generator, pen: fields.pen }) : screen] };
}

function nextMockupId({ mockupId, previousMockups }: Screen): string {
  const numbers = [mockupId, ...previousMockups.map((m) => m.id)].map((id) => Number(id?.match(/^mock-(\d+)$/)?.[1] ?? 0));
  return `mock-${Math.max(...numbers) + 1}`;
}

/** Keeps the current image with its own prompt, generator and Pencil frame, and makes the screen a draft again. */
export function replaceMockup(screen: Screen, next: { mockupPath: string; prompt?: string; generator?: string; pen?: PenFrame }): Screen {
  const { approvedBy: _, mockupId, mockupPath, prompt, generator, pen, ...rest } = screen;
  const previousMockups = mockupId && mockupPath ? [...screen.previousMockups, { id: mockupId, mockupPath, prompt, generator, pen }] : screen.previousMockups;
  return { ...rest, status: "draft", mockupId: nextMockupId(screen), ...next, previousMockups };
}

const samePath = (a: string | undefined, b: string) => a !== undefined && path.posix.normalize(a) === path.posix.normalize(b);

/** The patch's image, if it is another one than the current. */
export function newMockupPath(screen: Screen, { mockupPath }: ScreenPatch): string | undefined {
  return mockupPath !== undefined && !samePath(screen.mockupPath, mockupPath) ? mockupPath : undefined;
}

const orNothing = <T>(value: T | null | undefined, current: T | undefined) => (value === undefined ? current : (value ?? undefined));

export function updateScreen(design: Design, screenId: string, patch: ScreenPatch): Design {
  let screen = findScreen(design, screenId);
  const mockupPath = newMockupPath(screen, patch);
  if (mockupPath) {
    const planned = screen.mockupPath ? {} : { prompt: screen.prompt, generator: screen.generator, pen: screen.pen };
    screen = replaceMockup(screen, { mockupPath, ...planned });
  }
  const codeTarget = patch.codeTarget && {
    component: orNothing(patch.codeTarget.component, screen.codeTarget?.component),
    layoutNotes: orNothing(patch.codeTarget.layoutNotes, screen.codeTarget?.layoutNotes),
  };
  return replaceScreen(design, {
    ...screen,
    title: patch.title ?? screen.title,
    prompt: orNothing(patch.prompt, screen.prompt),
    generator: orNothing(patch.generator, screen.generator),
    pen: orNothing(patch.pen, screen.pen),
    codeTarget: orNothing(codeTarget, screen.codeTarget),
  });
}

/** The fields a change emptied, with their old values. What moved to previousMockups isn't lost, so it isn't named. */
export function erasedFields(before: Screen, after: Screen): Partial<Screen> | undefined {
  const lost = <T extends object>(old: T, now: Partial<T>, keys: (keyof T)[]) =>
    Object.fromEntries(keys.filter((k) => old[k] !== undefined && now[k] === undefined).map((k) => [k, old[k]])) as Partial<T>;
  const inHistory = before.mockupId !== undefined && before.mockupId !== after.mockupId;
  const codeTarget = lost(before.codeTarget ?? {}, after.codeTarget ?? {}, ["component", "layoutNotes"]);
  const erased = {
    ...(inHistory ? {} : lost(before, after, ["prompt", "generator", "pen"])),
    ...(Object.keys(codeTarget).length ? { codeTarget } : {}),
  };
  return Object.keys(erased).length ? erased : undefined;
}

export function deleteScreen(design: Design, screenId: string): Design {
  const { id } = findScreen(design, screenId);
  return { ...design, screens: design.screens.filter((s) => s.id !== id) };
}

/** settings are needed only for approving. */
export function setStatus(design: Design, screenId: string, status: Status, who: Author, settings: Settings | undefined): { design: Design; warning?: string } {
  const screen = findScreen(design, screenId);
  if (screen.status === status) return { design };
  if (status === "draft") {
    const { approvedBy: _, ...rest } = screen;
    return { design: replaceScreen(design, { ...rest, status }) };
  }
  if (status === "implemented") {
    if (screen.status !== "approved") throw new DesignError(`${screenId} is a draft. It must be approved before it can be implemented.`);
    return { design: replaceScreen(design, { ...screen, status }) };
  }
  if (!settings) throw new Error("approving needs the project's settings");
  if (!mayApprove(settings, who)) {
    throw new DesignError(
      who === "llm"
        ? "Only the owner can approve screens in this project (DSGN_APPROVAL=human). Ask them to approve it in the dsgn viewer in VS Code."
        : "Only Claude can approve screens in this project (DSGN_APPROVAL=claude).",
    );
  }
  const open = screen.annotations.filter((a) => a.kind === "mockup" && !a.resolved).length;
  return {
    design: replaceScreen(design, { ...screen, status, approvedBy: who }),
    ...(open ? { warning: `${screenId} is approved with ${open} open mockup ${open === 1 ? "note" : "notes"}.` } : {}),
  };
}

function newAnnotationId(taken: string[]): string {
  for (;;) {
    const id = `ann-${crypto.randomUUID().slice(0, 8)}`;
    if (!taken.includes(id)) return id;
  }
}

function checkBox({ x, y, w, h }: Box, size: Size, surface: string): void {
  if (x + w > size.width || y + h > size.height) throw new DesignError(`The box goes outside the ${surface}, which is ${size.width}x${size.height}.`);
}

const surfaceOf = (screen: Screen) => (screen.mockupPath ? "image" : "viewport");

/** size is the current mockup's, or the viewport's when the screen has no mockup. */
export function addAnnotation(design: Design, screenId: string, note: NewAnnotation, size: Size): { design: Design; annotation: Annotation } {
  const screen = findScreen(design, screenId);
  checkBox(note.box, size, surfaceOf(screen));
  const annotation: Annotation = {
    id: newAnnotationId(screen.annotations.map((a) => a.id)),
    ...(screen.mockupId ? { mockupId: screen.mockupId } : {}),
    ...note,
    resolved: false,
  };
  return { design: replaceScreen(design, { ...screen, annotations: [...screen.annotations, annotation] }), annotation };
}

function screenWithNote(design: Design, screenId: string, annotationId: string): Screen {
  const screen = findScreen(design, screenId);
  if (!screen.annotations.some((a) => a.id === annotationId)) {
    const known = screen.annotations.map((a) => a.id).join(", ");
    throw new DesignError(`There is no note "${annotationId}" on ${screenId}. ${known ? `Its notes: ${known}.` : "It has no notes."}`);
  }
  return screen;
}

const patchNote = (design: Design, screen: Screen, annotationId: string, patch: Partial<Annotation>) =>
  replaceScreen(design, { ...screen, annotations: screen.annotations.map((a) => (a.id === annotationId ? { ...a, ...patch } : a)) });

export function resolveAnnotation(design: Design, screenId: string, annotationId: string, resolved: boolean): Design {
  return patchNote(design, screenWithNote(design, screenId, annotationId), annotationId, { resolved });
}

export type AnnotationPatch = Partial<Pick<Annotation, "note" | "kind">> & { box?: { box: Box; size: Size } };

/** A box can only be moved on the image the screen has now. */
export function changeAnnotation(design: Design, screenId: string, annotationId: string, { box: moved, ...patch }: AnnotationPatch): Design {
  const screen = screenWithNote(design, screenId, annotationId);
  if (!moved) return patchNote(design, screen, annotationId, patch);
  if (screen.annotations.find((a) => a.id === annotationId)!.mockupId !== screen.mockupId) throw new DesignError("This note belongs to an earlier image, so its box can't be moved.");
  checkBox(moved.box, moved.size, surfaceOf(screen));
  return patchNote(design, screen, annotationId, { ...patch, box: moved.box });
}

export function deleteAnnotation(design: Design, screenId: string, annotationId: string): Design {
  const screen = screenWithNote(design, screenId, annotationId);
  return replaceScreen(design, { ...screen, annotations: screen.annotations.filter((a) => a.id !== annotationId) });
}
