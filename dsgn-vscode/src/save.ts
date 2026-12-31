import { setTimeout as sleep } from "node:timers/promises";
import { DesignError } from "@dsgn/core/design";
import { applyEdit, type ProjectFacts } from "./edits";
import type { Edit, EditResult } from "./messages";

/** The open .dsgn file, as far as saving an edit needs it. */
export interface OpenFile {
  text(): string;
  hasUnsavedText(): boolean;
  textOnDisk(): Promise<string>;
  replace(text: string): Promise<boolean>;
  save(): Promise<boolean>;
  /** Runs the work while no dsgn server writes the file. */
  locked<T>(work: () => Promise<T>): Promise<T>;
}

const RELOAD_MS = 3_000;

/** VS Code needs a moment to load what a server has just written. */
async function waitForReload(file: OpenFile): Promise<void> {
  const giveUpAt = Date.now() + RELOAD_MS;
  while (!file.hasUnsavedText() && (await file.textOnDisk()) !== file.text()) {
    if (Date.now() > giveUpAt) throw new DesignError("VS Code hasn't loaded the latest version of this file yet. Try again.");
    await sleep(25);
  }
}

export async function saveEdit(file: OpenFile, edit: Edit, project: ProjectFacts): Promise<EditResult> {
  try {
    return await file.locked(async () => {
      await waitForReload(file);
      const { text, noteId } = await applyEdit(file.text(), edit, project);
      if (text !== file.text() && !(await file.replace(text))) return { problem: "VS Code didn't accept the change. Try again." };
      if (file.hasUnsavedText() && !(await file.save())) return { noteId, problem: "The change is made but couldn't be saved. Save the file yourself to keep it." };
      return { noteId };
    });
  } catch (e) {
    if (e instanceof DesignError) return { problem: e.message };
    throw e;
  }
}
