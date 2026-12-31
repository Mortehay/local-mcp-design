import { DesignError, parseDesign, summarize } from "@dsgn/core/design";
import type { FoundFrame } from "@dsgn/core/files";
import type { PenFrame } from "@dsgn/core/schema";
import { mayApprove, type Settings } from "@dsgn/core/settings";
import type { Approval, Image, View } from "./messages";

export interface Surroundings {
  findImage(mockupPath: string): Promise<Image>;
  findFrame(pen: PenFrame): Promise<FoundFrame>;
  settings(): Promise<Settings>;
}

async function approvalOf(readSettings: () => Promise<Settings>): Promise<Approval> {
  try {
    if (mayApprove(await readSettings(), "human")) return { allowed: true };
    return { allowed: false, reason: "Only Claude approves screens in this project (DSGN_APPROVAL=claude in .env)." };
  } catch (e) {
    if (e instanceof DesignError) return { allowed: false, reason: e.message };
    throw e;
  }
}

/** What the webview shows for the text of a .dsgn file. */
export async function viewOf(text: string, { findImage, findFrame, settings }: Surroundings): Promise<View> {
  if (!text.trim()) return { kind: "empty" };
  try {
    const { name, viewport, screens } = parseDesign(text);
    return {
      kind: "design",
      name,
      viewport,
      approval: await approvalOf(settings),
      screens: await Promise.all(screens.map(async (screen) => {
        const drawn = [{ id: screen.mockupId ?? "", pen: screen.pen }, ...screen.previousMockups].flatMap(({ id, pen }) => (pen ? [{ id, pen }] : []));
        const { openCodeNotes, openMockupNotes } = summarize(screen);
        return {
          ...screen,
          openNotes: openCodeNotes + openMockupNotes,
          image: screen.mockupPath ? await findImage(screen.mockupPath) : null,
          earlierImages: Object.fromEntries(await Promise.all(screen.previousMockups.map(async (m) => [m.id, await findImage(m.mockupPath)] as const))),
          penFrames: Object.fromEntries(await Promise.all(drawn.map(async ({ id, pen }) => [id, await findFrame(pen)] as const))),
        };
      })),
    };
  } catch (e) {
    if (e instanceof DesignError) return { kind: "invalid", problem: e.message };
    throw e;
  }
}
