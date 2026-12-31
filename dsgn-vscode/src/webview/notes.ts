import type { Annotation, Screen } from "@dsgn/core/schema";

export interface NumberedNote extends Annotation { number: number }

/** A screen's notes with their numbers, split into those drawn on the current image and those from before it. */
export function splitNotes({ annotations, mockupId }: Pick<Screen, "annotations" | "mockupId">) {
  const notes: NumberedNote[] = annotations.map((note, i) => ({ ...note, number: i + 1 }));
  return {
    current: notes.filter((n) => n.mockupId === mockupId),
    earlier: notes.filter((n) => n.mockupId !== mockupId),
  };
}

/** Keeps the chosen screen as long as it exists, and otherwise takes the first. */
export function chooseScreen<T extends { id: string }>(screens: T[], chosen: string | undefined): T | undefined {
  return screens.find((s) => s.id === chosen) ?? screens[0];
}
