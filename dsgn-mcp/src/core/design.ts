import { z } from "zod";
import { Design, FORMAT_VERSION, type Screen, type Viewport } from "./schema.js";

/** A problem the caller can fix. The message is safe to show. */
export class DesignError extends Error {}

const MAX_PROBLEMS = 10;

function describe(error: z.ZodError): string {
  const lines = error.issues.slice(0, MAX_PROBLEMS).map(({ path, message }) => {
    const where = path.reduce<string>((at, key) => (typeof key === "number" ? `${at}[${key}]` : at ? `${at}.${String(key)}` : String(key)), "");
    return `- ${where || "file"}: ${message}`;
  });
  const more = error.issues.length - lines.length;
  return [...lines, ...(more > 0 ? [`- and ${more} more`] : [])].join("\n");
}

function check(value: unknown): Design {
  const result = Design.safeParse(value);
  if (!result.success) throw new DesignError(`The design is not valid:\n${describe(result.error)}`);
  return result.data;
}

export function parseDesign(text: string): Design {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new DesignError(`The file is not valid JSON: ${(e as Error).message}`);
  }
  return check(value);
}

export function formatDesign(design: Design): string {
  return `${JSON.stringify(check(design), null, 2)}\n`;
}

export function newDesign(name: string, viewport: Viewport): Design {
  return check({ version: FORMAT_VERSION, name, viewport, screens: [] });
}

export function findScreen(design: Design, screenId: string): Screen {
  const screen = design.screens.find((s) => s.id === screenId);
  if (screen) return screen;
  const known = design.screens.map((s) => s.id).join(", ");
  throw new DesignError(`There is no screen "${screenId}". ${known ? `Screens in this file: ${known}.` : "This file has no screens yet."}`);
}

export function summarize({ id, title, status, annotations }: Screen) {
  const open = annotations.filter((a) => !a.resolved);
  return {
    id,
    title,
    status,
    openCodeNotes: open.filter((a) => a.kind === "code").length,
    openMockupNotes: open.filter((a) => a.kind === "mockup").length,
  };
}
