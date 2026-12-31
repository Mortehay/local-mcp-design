# dsgn for VS Code

Shows `.dsgn` design files: the screens, their mockup images with the notes drawn on them, and the details Claude works from. Changes Claude makes appear at once.

**Current state:** you can view designs and write notes. Editing screens and approving come next.

## Install

In the dsgn repository, with Docker and `make`:

```bash
make vscode-package
code --install-extension dsgn-vscode/dsgn-vscode.vsix
```

Then open any `.dsgn` file. The menu at the top right of the editor, **Design** or **Text Editor**, switches between the viewer and the text. VS Code remembers the choice, so a file you opened as text before installing may need that switch once.

## Use

| To | Do |
|---|---|
| Choose a screen | Click it on the left. The number is how many notes are open |
| Find a note | Click its box on the image, or the note on the right |
| Add a note | Press **Add note** or `n`, drag a box, write the note and choose what should change: the code or the next image. `Ctrl+Enter` saves, `Escape` cancels |
| Change a note | Select it, then use **Resolve**, **Edit** or **Delete…** on the right |
| Zoom | Ctrl and the mouse wheel, the buttons, or `+` and `-` |
| Fit, or show at 100% | `0` or `1` |
| Move the image | Drag it, scroll, or use the arrow keys |
| Resize the panes | Drag the lines between them, or focus one and use the arrow keys |

Blue solid boxes are code notes: changes for the code. Orange dashed boxes are mockup notes: changes for the next image. Your theme may use other shades. Notes made on an earlier image are listed separately and not drawn.

Every change is saved at once, also undo and redo. If Claude changes the file while you write, your text stays; if the image was replaced, you are asked to draw the box again. A note on an earlier image can be edited, but its box can't be moved.

Images are shown only from the open folder.

## Develop

```bash
make vscode-build
make vscode-test
```

The file format comes from `../dsgn-mcp/src/core`, through the `@dsgn/core` alias in `tsconfig.json`, `esbuild.mjs` and `vitest.config.mts`.
