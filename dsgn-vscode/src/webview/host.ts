import type { Edit, EditResult, FromWebview, Request, ToWebview } from "../messages";
import type { Draft } from "./drafts";
import type { Point, Zoom } from "./geometry";

/** What the viewer remembers while its tab is hidden. */
export interface Memory {
  screen?: string;
  zoom: Zoom;
  isBoardOpen: boolean;
  board: { zoom: Zoom; scroll: Point };
  listWidth: number;
  detailsWidth: number;
  /** By screen id. */
  drafts: Record<string, Draft>;
}

declare function acquireVsCodeApi(): { postMessage(message: FromWebview): void; getState(): Partial<Memory> | undefined; setState(memory: Memory): unknown };

const vscode = acquireVsCodeApi();

export const send = (message: FromWebview) => vscode.postMessage(message);
export const recall = (): Memory => ({ zoom: "fit", isBoardOpen: false, board: { zoom: "fit", scroll: { x: 0, y: 0 } }, listWidth: 220, detailsWidth: 320, drafts: {}, ...vscode.getState() });
export const remember = (memory: Memory): void => {
  vscode.setState(memory);
};

const waiting = new Map<number, (result: EditResult) => void>();
let lastRequest = 0;

window.addEventListener("message", ({ data }: MessageEvent<ToWebview>) => {
  if (data.type !== "edited") return;
  waiting.get(data.request)?.(data.result);
  waiting.delete(data.request);
});

export function ask(what: Request): Promise<EditResult> {
  const request = ++lastRequest;
  return new Promise((resolve) => {
    waiting.set(request, resolve);
    send({ request, ...what });
  });
}

export const sendEdit = (edit: Edit) => ask({ type: "edit", edit });
