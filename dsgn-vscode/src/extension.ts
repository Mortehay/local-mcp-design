import * as vscode from "vscode";
import { DesignEditor } from "./editor";

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(DesignEditor.viewType, new DesignEditor(context.extensionUri)));
}
