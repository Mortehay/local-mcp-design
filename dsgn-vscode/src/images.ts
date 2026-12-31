import { realpath } from "node:fs/promises";
import path from "node:path";
import * as vscode from "vscode";
import type { Image } from "./messages";

const isInside = (root: string, target: string) => target.startsWith(root.endsWith("/") ? root : `${root}/`);

/** Finds a mockup for the webview. Only files inside root are allowed, also after following symlinks. */
export async function findImage(root: vscode.Uri, design: vscode.Uri, mockupPath: string, webview: vscode.Webview): Promise<Image> {
  const target = vscode.Uri.joinPath(design, "..", mockupPath);
  const shown = path.posix.relative(root.path, target.path);
  const outside = { path: shown, problem: "The image is outside the project." };
  if (!isInside(root.path, target.path)) return outside;
  try {
    const { type, mtime } = await vscode.workspace.fs.stat(target);
    if (!(type & vscode.FileType.File)) return { path: shown, problem: "There is no image at this path." };
    if (target.scheme === "file") {
      const [realRoot, realTarget] = await Promise.all([realpath(root.fsPath), realpath(target.fsPath)]);
      if (!isInside(vscode.Uri.file(realRoot).path, vscode.Uri.file(realTarget).path)) return outside;
    }
    return { path: shown, src: webview.asWebviewUri(target).with({ query: `v=${mtime}` }).toString() };
  } catch {
    return { path: shown, problem: "There is no image at this path." };
  }
}
