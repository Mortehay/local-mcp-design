import type { ScreenPatch } from "@dsgn/core/changes";
import type { FoundFrame } from "@dsgn/core/files";
import type { Annotation, Box, Design, NoteKind, Screen, Status, Viewport } from "@dsgn/core/schema";

/** An image the webview can load, or why there is none. */
export type Image = { path: string; src: string; size?: { width: number; height: number } } | { path: string; problem: string };

export interface ScreenView extends Screen {
  openNotes: number;
  image: Image | null;
  /** By mockup id. */
  earlierImages: Record<string, Image>;
  /** The Pencil frames of the images, by mockup id, and under "" when there is no image yet. */
  penFrames: Record<string, FoundFrame>;
}

/** Whether the owner may approve screens, and why not. */
export type Approval = { allowed: true } | { allowed: false; reason: string };

export type View =
  | { kind: "empty" }
  | { kind: "invalid"; problem: string }
  | ({ kind: "design"; screens: ScreenView[]; approval: Approval } & Pick<Design, "name" | "viewport">);

/** Where a box was drawn. The edit is refused if the screen has another image by now. */
export interface DrawnBox {
  box: Box;
  size: { width: number; height: number };
  mockupId?: string;
}

export type ScreenEdit = { screenId: string } & (
  | { type: "updateScreen"; patch: ScreenPatch }
  /** seenMockup is the image the owner was looking at. */
  | { type: "setStatus"; status: Status; seenMockup: string | undefined }
  | { type: "addNote"; note: string; kind: NoteKind; drawn: DrawnBox }
  | { type: "changeNote"; noteId: string; patch: Partial<Pick<Annotation, "note" | "kind">>; drawn?: DrawnBox }
  | { type: "resolveNote"; noteId: string; resolved: boolean }
  | { type: "deleteNote"; noteId: string }
);

export type Edit =
  | { type: "createDesign"; name: string; viewport: Viewport }
  | { type: "addScreen"; id: string; title: string }
  | ScreenEdit;

/** problem is a message for the owner; nothing was changed then. */
export type EditResult = { noteId?: string; problem?: string };

export type ToWebview = { type: "view"; view: View } | { type: "edited"; request: number; result: EditResult };
export type FromWebview = { type: "ready" } | { type: "openAsText" } | ({ request: number } & Request);

/** Everything the webview gets an EditResult for. */
export type Request = { type: "edit"; edit: Edit } | { type: "chooseMockup"; screenId: string } | { type: "copyInstruction"; screenId: string };
