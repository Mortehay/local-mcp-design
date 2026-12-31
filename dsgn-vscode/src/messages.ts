import type { Annotation, Box, Design, NoteKind, Screen } from "@dsgn/core/schema";

/** An image the webview can load, or why there is none. */
export type Image = { path: string; src: string } | { path: string; problem: string };

export interface ScreenView extends Screen {
  openNotes: number;
  image: Image | null;
}

export type View =
  | { kind: "empty" }
  | { kind: "invalid"; problem: string }
  | ({ kind: "design"; screens: ScreenView[] } & Pick<Design, "name" | "viewport">);

/** Where a box was drawn. The edit is refused if the screen has another image by now. */
export interface DrawnBox {
  box: Box;
  size: { width: number; height: number };
  mockupId?: string;
}

export type Edit = { screenId: string } & (
  | { type: "addNote"; note: string; kind: NoteKind; drawn: DrawnBox }
  | { type: "changeNote"; noteId: string; patch: Partial<Pick<Annotation, "note" | "kind">>; drawn?: DrawnBox }
  | { type: "resolveNote"; noteId: string; resolved: boolean }
  | { type: "deleteNote"; noteId: string }
);

/** problem is a message for the owner; nothing was changed then. */
export type EditResult = { noteId?: string; problem?: string };

export type ToWebview = { type: "view"; view: View } | { type: "edited"; request: number; result: EditResult };
export type FromWebview = { type: "ready" } | { type: "openAsText" } | { type: "edit"; request: number; edit: Edit };
