import type { Annotation, NoteKind } from "@dsgn/core/schema";
import type { Edit } from "../messages";
import type { Box, Size } from "./geometry";

/** A note being written. It is kept until it is saved or cancelled, whatever happens to the file. */
export interface Draft {
  note: string;
  kind: NoteKind;
  /** Absent when editing a note of an earlier image, whose box can't be moved. */
  box?: Box;
  /** The image the box is drawn on. */
  mockupId?: string;
  /** The note as it was, when an existing one is edited. */
  original?: Annotation;
}

export function draftOf(note: Annotation, currentMockupId: string | undefined): Draft {
  const { note: text, kind, box, mockupId } = note;
  return { note: text, kind, original: note, ...(mockupId === currentMockupId ? { box, mockupId } : {}) };
}

/** The box belongs to an image the screen no longer has. */
export const needsNewBox = (draft: Draft, currentMockupId: string | undefined) => draft.box !== undefined && draft.mockupId !== currentMockupId;

const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Sends only what the owner changed, so a change Claude made to the rest of the note stays. */
export function editOf(screenId: string, { note, kind, box, mockupId, original }: Draft, size: Size): Edit | undefined {
  const text = note.trim();
  if (!original) return box && { type: "addNote", screenId, note: text, kind, drawn: { box, size, mockupId } };
  const patch = { ...(text !== original.note ? { note: text } : {}), ...(kind !== original.kind ? { kind } : {}) };
  const drawn = box && !(sameBox(box, original.box) && mockupId === original.mockupId) ? { box, size, mockupId } : undefined;
  return Object.keys(patch).length || drawn ? { type: "changeNote", screenId, noteId: original.id, patch, drawn } : undefined;
}
