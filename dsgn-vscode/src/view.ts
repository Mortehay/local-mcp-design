import { DesignError, parseDesign, summarize } from "@dsgn/core/design";
import type { Image, View } from "./messages";

/** What the webview shows for the text of a .dsgn file. */
export async function viewOf(text: string, findImage: (mockupPath: string) => Promise<Image>): Promise<View> {
  if (!text.trim()) return { kind: "empty" };
  try {
    const { name, viewport, screens } = parseDesign(text);
    return {
      kind: "design",
      name,
      viewport,
      screens: await Promise.all(screens.map(async (screen) => {
        const { openCodeNotes, openMockupNotes } = summarize(screen);
        return { ...screen, openNotes: openCodeNotes + openMockupNotes, image: screen.mockupPath ? await findImage(screen.mockupPath) : null };
      })),
    };
  } catch (e) {
    if (e instanceof DesignError) return { kind: "invalid", problem: e.message };
    throw e;
  }
}
