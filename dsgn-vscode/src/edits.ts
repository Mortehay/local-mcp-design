import { addAnnotation, addScreen, changeAnnotation, deleteAnnotation, newMockupPath, resolveAnnotation, setStatus, updateScreen } from "@dsgn/core/changes";
import { DesignError, findScreen, formatDesign, newDesign, parseDesign } from "@dsgn/core/design";
import type { Design } from "@dsgn/core/schema";
import type { Settings } from "@dsgn/core/settings";
import type { DrawnBox, Edit } from "./messages";

function checkImage(design: Design, screenId: string, { mockupId }: DrawnBox): void {
  if (findScreen(design, screenId).mockupId !== mockupId) throw new DesignError("This screen got another image in the meantime. Draw the box again.");
}

/** What an edit needs to know about the project around the file. */
export interface ProjectFacts {
  settings(): Promise<Settings>;
  /** Throws if there is no usable image at this path. */
  checkMockup(mockupPath: string): Promise<unknown>;
}

/** Makes the owner's edit in the text of a .dsgn file. */
export async function applyEdit(text: string, edit: Edit, project: ProjectFacts): Promise<{ text: string; noteId?: string }> {
  if (edit.type === "createDesign") {
    if (text.trim()) throw new DesignError("This file isn't empty any more. Nothing was changed.");
    return { text: formatDesign(newDesign(edit.name, edit.viewport)) };
  }
  const design = parseDesign(text);
  if (edit.type === "addScreen") return { text: formatDesign(addScreen(design, { id: edit.id, title: edit.title })) };
  const { screenId } = edit;
  switch (edit.type) {
    case "updateScreen": {
      const mockupPath = newMockupPath(findScreen(design, screenId), edit.patch);
      if (mockupPath) await project.checkMockup(mockupPath);
      return { text: formatDesign(updateScreen(design, screenId, edit.patch)) };
    }
    case "setStatus": {
      if (edit.status === "approved" && findScreen(design, screenId).mockupId !== edit.seenMockup) {
        throw new DesignError("The image has just changed. Look at the new one, then approve.");
      }
      const settings = edit.status === "approved" ? await project.settings() : undefined;
      return { text: formatDesign(setStatus(design, screenId, edit.status, "human", settings).design) };
    }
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
