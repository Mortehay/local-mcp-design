import { realpath } from "node:fs/promises";
import path from "node:path";
import { imageSizeFromFile } from "image-size/fromFile";
import * as vscode from "vscode";
import type { Image } from "./messages";

const isInside = (root: string, target: string) => target.startsWith(root.endsWith("/") ? root : `${root}/`);

const sizes = new Map<string, { mtime: number; size: Promise<{ width: number; height: number } | undefined> }>();

/** Reads each version of a file only once. Undefined if the size can't be found. */
function sizeOf(file: string, mtime: number) {
  const known = sizes.get(file);
  if (known?.mtime === mtime) return known.size;
  const size = imageSizeFromFile(file).then(({ width, height }) => (width && height ? { width, height } : undefined), () => undefined);
  sizes.set(file, { mtime, size });
  return size;
}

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
    return { path: shown, src: webview.asWebviewUri(target).with({ query: `v=${mtime}` }).toString(), size: target.scheme === "file" ? await sizeOf(target.fsPath, mtime) : undefined };
  } catch {
    return { path: shown, problem: "There is no image at this path." };
  }
}
