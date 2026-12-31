import path from "node:path";
import type { Annotation, NoteKind, Screen } from "@dsgn/core/schema";

const STATUS = {
  draft: "draft. It must be approved before you write its code.",
  approved: "approved, so its code can be written.",
  implemented: "implemented.",
};

/** A task the owner can paste into Claude. file is relative to the project. */
export function instructionFor(file: string, screen: Screen): string {
  const { id, title, status, mockupId, mockupPath, pen, codeTarget, annotations } = screen;
  const inProject = (relative: string) => path.posix.join(path.posix.dirname(file), relative);
  const line = ({ id, box: { x, y, w, h }, note, mockupId: drawnOn }: Annotation) => {
    const where = drawnOn === mockupId ? "" : drawnOn ? `, drawn on the earlier image ${drawnOn}` : ", from before the first image";
    return `- ${id} (x ${x}, y ${y}, ${w} x ${h}${where}): ${note.replaceAll("\n", "\n  ")}`;
  };
  const notes = (kind: NoteKind, heading: string) => {
    const open = annotations.filter((a) => a.kind === kind && !a.resolved);
    return open.length ? ["", heading, ...open.map(line)] : [];
  };
  return [
    `Work on the screen "${title}" (id ${id}) in ${file} with the dsgn tools.`,
    "First call get_workflow and follow it, then call get_screen for the latest state.",
    "",
    `Status: ${STATUS[status]}`,
    `Mockup: ${mockupPath ? inProject(mockupPath) : "none yet"}`,
    ...(pen ? [`Drawn in Pencil: ${inProject(pen.file)}, frame ${pen.frame}`] : []),
    ...(codeTarget?.component ? [`Component: ${codeTarget.component}`] : []),
    ...(codeTarget?.layoutNotes ? [`Layout notes: ${codeTarget.layoutNotes}`] : []),
    ...notes("code", "Open code notes, to change in the code:"),
    ...notes("mockup", "Open mockup notes, to change in the next image:"),
    "",
  ].join("\n");
}
