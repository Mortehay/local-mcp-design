import { randomBytes } from "node:crypto";
import { realpath } from "node:fs/promises";
import { withLock } from "@dsgn/core/lock";
import * as vscode from "vscode";
import { findImage } from "./images";
import type { Edit, EditResult, FromWebview, ToWebview } from "./messages";
import { type OpenFile, saveEdit } from "./save";
import { viewOf } from "./view";

export class DesignEditor implements vscode.CustomTextEditorProvider {
  static readonly viewType = "dsgn.design";

  constructor(private readonly extension: vscode.Uri) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const { webview } = panel;
    const dist = vscode.Uri.joinPath(this.extension, "dist");
    const root = vscode.workspace.getWorkspaceFolder(document.uri)?.uri ?? vscode.Uri.joinPath(document.uri, "..");
    webview.options = { enableScripts: true, localResourceRoots: [dist, root] };

    let latest = 0;
    const refresh = async () => {
      const mine = ++latest;
      const view = await viewOf(document.getText(), (mockupPath) => findImage(root, document.uri, mockupPath, webview));
      if (mine === latest) await webview.postMessage({ type: "view", view } satisfies ToWebview);
    };

    const file = openFile(document);
    const answer = async (request: number, edit: Edit) => {
      const result = await saveEdit(file, edit).catch((e: unknown): EditResult => {
        console.error("dsgn: the edit failed", e);
        return { problem: `The change couldn't be made: ${e instanceof Error ? e.message : String(e)}` };
      });
      await webview.postMessage({ type: "edited", request, result } satisfies ToWebview);
    };

    const images = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, "**/*.{png,jpg,jpeg,webp,gif,avif}"));
    const listeners = [
      images,
      images.onDidCreate(refresh),
      images.onDidChange(refresh),
      images.onDidDelete(refresh),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString() || !e.contentChanges.length) return;
        void refresh();
        // An unsaved undo would keep later changes by Claude from loading.
        if (e.reason !== undefined && panel.active) void document.save();
      }),
      webview.onDidReceiveMessage((message: FromWebview) => {
        if (message.type === "ready") void refresh();
        if (message.type === "edit") void answer(message.request, message.edit);
        if (message.type === "openAsText") void vscode.commands.executeCommand("vscode.openWith", document.uri, "default");
      }),
    ];
    panel.onDidDispose(() => {
      latest = Infinity;
      for (const listener of listeners) listener.dispose();
    });

    webview.html = page(webview, dist);
  }
}

function openFile(document: vscode.TextDocument): OpenFile {
  return {
    text: () => document.getText(),
    hasUnsavedText: () => document.isDirty,
    textOnDisk: async () => new TextDecoder().decode(await vscode.workspace.fs.readFile(document.uri)),
    replace: async (text) => {
      const edit = new vscode.WorkspaceEdit();
      edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), text);
      return vscode.workspace.applyEdit(edit);
    },
    save: async () => document.save(),
    locked: async (work) => (document.uri.scheme === "file" ? withLock(await realpath(document.uri.fsPath), work) : work()),
  };
}

function page(webview: vscode.Webview, dist: vscode.Uri): string {
  const nonce = randomBytes(16).toString("hex");
  const url = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(dist, name)).toString();
  const policy = [
    "default-src 'none'",
    `img-src ${webview.cspSource}`,
    `font-src ${webview.cspSource}`,
    `style-src ${webview.cspSource}`,
    `script-src 'nonce-${nonce}'`,
  ].join("; ");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${url("webview.css")}">
<title>Design</title>
</head>
<body>
<div id="root"></div>
<script nonce="${nonce}" src="${url("webview.js")}"></script>
</body>
</html>`;
}
