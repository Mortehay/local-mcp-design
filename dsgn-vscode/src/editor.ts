import { randomBytes } from "node:crypto";
import { realpath } from "node:fs/promises";
import path from "node:path";
import { DesignError, findScreen, parseDesign } from "@dsgn/core/design";
import { Project } from "@dsgn/core/files";
import { withLock } from "@dsgn/core/lock";
import * as vscode from "vscode";
import { findImage } from "./images";
import type { ProjectFacts } from "./edits";
import { instructionFor } from "./instruction";
import type { EditResult, FromWebview, Request, ToWebview } from "./messages";
import { type OpenFile, saveEdit } from "./save";
import { type Surroundings, viewOf } from "./view";

export class DesignEditor implements vscode.CustomTextEditorProvider {
  static readonly viewType = "dsgn.design";

  constructor(private readonly extension: vscode.Uri) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const { webview } = panel;
    const dist = vscode.Uri.joinPath(this.extension, "dist");
    const root = vscode.workspace.getWorkspaceFolder(document.uri)?.uri ?? vscode.Uri.joinPath(document.uri, "..");
    webview.options = { enableScripts: true, localResourceRoots: [dist, root] };

    const relative = path.posix.relative(root.path, document.uri.path);
    const project = projectFacts(root, relative);

    let latest = 0;
    const refresh = async () => {
      const mine = ++latest;
      const view = await viewOf(document.getText(), { settings: project.settings, findFrame: project.findFrame, findImage: (mockupPath) => findImage(root, document.uri, mockupPath, webview) });
      if (mine === latest) await webview.postMessage({ type: "view", view } satisfies ToWebview);
    };

    const file = openFile(document);
    const handle = async (request: Request): Promise<EditResult> => {
      switch (request.type) {
        case "edit":
          return saveEdit(file, request.edit, project);
        case "chooseMockup": {
          const mockupPath = await chooseImage(document.uri);
          return mockupPath ? saveEdit(file, { type: "updateScreen", screenId: request.screenId, patch: { mockupPath } }, project) : {};
        }
        case "copyInstruction":
          await vscode.env.clipboard.writeText(instructionFor(relative, findScreen(parseDesign(document.getText()), request.screenId)));
          return {};
      }
    };
    const answer = async ({ request, ...asked }: { request: number } & Request) => {
      const result = await handle(asked).catch((e: unknown): EditResult => {
        if (e instanceof DesignError) return { problem: e.message };
        console.error("dsgn: the request failed", e);
        return { problem: `The change couldn't be made: ${e instanceof Error ? e.message : String(e)}` };
      });
      await webview.postMessage({ type: "edited", request, result } satisfies ToWebview);
    };

    const images = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, "**/*.{png,jpg,jpeg,webp,gif,avif,pen}"));
    const env = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, ".env"));
    const listeners = [
      env,
      env.onDidCreate(refresh),
      env.onDidChange(refresh),
      env.onDidDelete(refresh),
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
        if ("request" in message) void answer(message);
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

/** Uses the server's own code, so both follow the same rules. */
function projectFacts(root: vscode.Uri, file: string): ProjectFacts & Pick<Surroundings, "findFrame"> {
  const open = () => {
    if (root.scheme !== "file") throw new DesignError("This works only in a folder on this computer.");
    return Project.open(root.fsPath);
  };
  return {
    settings: async () => (await open()).settings(),
    findFrame: async (pen) => (root.scheme === "file" ? (await open()).penFrame(file, pen) : { path: pen.file, frame: pen.frame }),
    checkMockup: async (mockupPath) => (await open()).mockupSize(file, mockupPath),
  };
}

/** Returns the path as it is stored: relative to the .dsgn file. */
async function chooseImage(design: vscode.Uri): Promise<string | undefined> {
  const folder = vscode.Uri.joinPath(design, "..");
  const [chosen] = (await vscode.window.showOpenDialog({ defaultUri: folder, title: "Choose a mockup", openLabel: "Use as mockup", filters: { Images: ["png", "jpg", "jpeg", "webp", "gif", "avif"] } })) ?? [];
  if (!chosen) return undefined;
  const relative = path.posix.relative(folder.path, chosen.path);
  return relative.startsWith(".") ? relative : `./${relative}`;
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
