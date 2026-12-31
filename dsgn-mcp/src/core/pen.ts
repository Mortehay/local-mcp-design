import fs from "node:fs/promises";
import { DesignError } from "./design.js";

interface PenNode { type?: unknown; id?: unknown; name?: unknown; children?: unknown }
interface Entry { name?: string; isScreen: boolean }
/** What dsgn knows of a .pen file: its elements by id. isScreen marks the frames that lie directly on a page. */
export type PenIndex = ReadonlyMap<string, Entry>;

const MOST_SHOWN = 10;

function indexOf(text: string): PenIndex {
  const index = new Map<string, Entry>();
  const document = JSON.parse(text) as PenNode;
  if (!Array.isArray(document?.children)) throw new SyntaxError("not a Pencil document");
  const open = [{ nodes: document.children as unknown[], isPage: true }];
  for (let next = open.pop(); next; next = open.pop()) {
    for (const node of next.nodes as (PenNode | null)[]) {
      if (typeof node !== "object" || node === null) continue;
      if (typeof node.id === "string") index.set(node.id, { ...(typeof node.name === "string" ? { name: node.name } : {}), isScreen: next.isPage && node.type === "frame" });
      if (Array.isArray(node.children)) open.push({ nodes: node.children, isPage: node.type === "page" });
    }
  }
  return index;
}

const known = new Map<string, { version: string; index: PenIndex }>();

/** Reads each version of a file only once, because these files can be large. */
export async function readPen(target: string, shown: string): Promise<PenIndex> {
  const { mtimeMs, size } = await fs.stat(target);
  const version = `${mtimeMs} ${size}`;
  const before = known.get(target);
  if (before?.version === version) return before.index;
  let index: PenIndex;
  try {
    index = indexOf(await fs.readFile(target, "utf8"));
  } catch (e) {
    if (e instanceof SyntaxError) throw new DesignError(`${shown} can't be read as a Pencil file.`);
    throw e;
  }
  known.set(target, { version, index });
  return index;
}

/** Says which frames could have been meant, so that a name can be turned into an id. */
export function noFrame(index: PenIndex, frame: string, shown: string): string {
  const screens = [...index].filter(([, { isScreen }]) => isScreen);
  const alike = screens.filter(([, { name }]) => name?.toLowerCase().includes(frame.toLowerCase()));
  const listed = alike.length ? alike : screens;
  const list = listed.slice(0, MOST_SHOWN).map(([id, { name }]) => (name ? `${id} (${name})` : id)).join(", ");
  const more = listed.length > MOST_SHOWN ? ` and ${listed.length - MOST_SHOWN} more` : "";
  return `There is no frame with the id "${frame}" in ${shown}. ${list ? `${alike.length ? "Frames with that in their name" : "Its frames"}: ${list}${more}.` : "It has no frames."}`;
}
