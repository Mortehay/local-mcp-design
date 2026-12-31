import { addAnnotation, changeAnnotation, deleteAnnotation, resolveAnnotation } from "@dsgn/core/changes";
import { DesignError, findScreen, formatDesign, parseDesign } from "@dsgn/core/design";
import type { Design } from "@dsgn/core/schema";
import type { DrawnBox, Edit } from "./messages";

function checkImage(design: Design, screenId: string, { mockupId }: DrawnBox): void {
  if (findScreen(design, screenId).mockupId !== mockupId) throw new DesignError("This screen got another image in the meantime. Draw the box again.");
}

/** Makes the owner's edit in the text of a .dsgn file. */
export function applyEdit(text: string, edit: Edit): { text: string; noteId?: string } {
  const design = parseDesign(text);
  const { screenId } = edit;
  switch (edit.type) {
    case "addNote": {
      checkImage(design, screenId, edit.drawn);
      const { note, kind, drawn: { box, size } } = edit;
      const added = addAnnotation(design, screenId, { note, kind, box, author: "human" }, size);
      return { text: formatDesign(added.design), noteId: added.annotation.id };
    }
    case "changeNote": {
      const { noteId, patch, drawn } = edit;
      if (drawn) checkImage(design, screenId, drawn);
      return { text: formatDesign(changeAnnotation(design, screenId, noteId, { ...patch, ...(drawn && { box: drawn }) })), noteId };
    }
    case "resolveNote":
      return { text: formatDesign(resolveAnnotation(design, screenId, edit.noteId, edit.resolved)), noteId: edit.noteId };
    case "deleteNote":
      return { text: formatDesign(deleteAnnotation(design, screenId, edit.noteId)) };
  }
}
