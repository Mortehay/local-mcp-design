import type { Annotation } from "@dsgn/core/schema";

export interface NumberedNote extends Annotation { number: number }

/** A screen's notes with their numbers, split into those drawn on the image that is shown and the others. */
export function splitNotes(annotations: Annotation[], shownMockup: string | undefined) {
  const notes: NumberedNote[] = annotations.map((note, i) => ({ ...note, number: i + 1 }));
  return {
    here: notes.filter((n) => n.mockupId === shownMockup),
    elsewhere: notes.filter((n) => n.mockupId !== shownMockup),
  };
}

/** Keeps the chosen screen as long as it exists, and otherwise takes the first. */
export function chooseScreen<T extends { id: string }>(screens: T[], chosen: string | undefined): T | undefined {
  return screens.find((s) => s.id === chosen) ?? screens[0];
}

/** An id for a new screen from its title. Titles without Latin letters or digits get a numbered one. */
export function idFrom(title: string, taken: string[]): string {
  const base = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "") || "screen";
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!taken.includes(id)) return id;
  }
}
