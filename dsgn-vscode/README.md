# dsgn for VS Code

Shows `.dsgn` design files: the screens, their mockup images with the notes drawn on them, and the details Claude works from. Changes Claude makes appear at once.

It works without Claude too. To give Claude its design tools, set up the [dsgn server](../dsgn-mcp/README.md). For an overview of both, see the [main README](../README.md).

## Install

You need VS Code 1.100 or newer. To build the extension you also need Docker and `make`. In the dsgn repository:

```bash
make vscode-package
code --install-extension dsgn-vscode/dsgn-vscode.vsix
```

Then open any `.dsgn` file. The menu at the top right of the editor, **Design** or **Text Editor**, switches between the viewer and the text. VS Code remembers the choice, so a file you opened as text before installing may need that switch once.

**On another computer:** copy `dsgn-vscode.vsix` there and run the second command, or choose **Install from VSIX…** in the `…` menu of the Extensions panel. Docker isn't needed for this.

**To update:** build and install again, then reload VS Code. The extension doesn't update itself. To see which version you have, open **dsgn** in the Extensions panel or run `code --list-extensions --show-versions`. What changed is in the [changelog](CHANGELOG.md).

## First design

1. Create an empty file such as `design/app.dsgn` and open it.
2. Enter a name and the screen size, then add a screen.
3. Save a mockup image in the same project and press **Choose a file…**.
4. Press **Add note** and drag a box on the image.
5. Press **Approve** when the screen looks right.

To look around first, open [the example](../dsgn-mcp/example/example.dsgn).

## Use

| To | Do |
|---|---|
| Choose a screen | Click it on the left. The number is how many notes are open |
| Start a design | Create an empty file ending in `.dsgn`, open it and fill in the form |
| Add a screen | Press **New screen** under the list |
| Change a screen | Type in the fields on the right. A field is saved when you leave it or press `Enter` (`Ctrl+Enter` in the long ones); `Escape` restores it |
| Set the image | Type its path under **File**, or press **Choose a file…** |
| Approve | Press **Approve**. `DSGN_APPROVAL` in the project's `.env` decides whether you may; if not, the reason is shown |
| See an earlier image | Choose it in the list above the image, or click one of its notes |
| Give Claude the task | Press **Copy Claude Instruction** and paste it into Claude Code |
| Compare all screens | Choose **All screens** at the top of the list. Zoom and move as with one image; click a screen, or press `Enter` on it, to open it |
| Find a note | Click its box on the image, or the note on the right |
| Add a note | Press **Add note** or `n`, drag a box, write the note and choose what should change: the code or the next image. `Ctrl+Enter` saves, `Escape` cancels |
| Change a note | Select it, then use **Resolve**, **Edit** or **Delete…** on the right |
| Zoom | Ctrl and the mouse wheel, the buttons, or `+` and `-` |
| Fit, or show at 100% | `0` or `1` |
| Move the image | Drag it, scroll, or use the arrow keys |
| Resize the panes | Drag the lines between them, or focus one and use the arrow keys |

Blue solid boxes are code notes: changes for the code. Orange dashed boxes are mockup notes: changes for the next image. Your theme may use other shades. Notes made on an earlier image are listed separately and drawn on that image only.

Every change is saved at once, also undo and redo. If Claude changes the file while you write, your text stays; if the image was replaced, you are asked to draw the box again. A note on an earlier image can be edited, but its box can't be moved.

For an image exported from Pencil, the details also show the `.pen` file and the frame. Claude sets that link; see [the server's guide](../dsgn-mcp/README.md#use-screens-drawn-in-pencil).

A new image follows the same rules as with Claude's tools: the old one is kept with its prompt and notes, and the screen becomes a draft again. If the image changes just before you press **Approve**, the approval is refused until you have seen the new one.

Images are shown only from the open folder.

## If something doesn't work

- **The file opens as text:** choose **Design** in the menu at the top right of the editor.
- **An image isn't shown:** the message above it names the file. It must be inside the folder that is open in VS Code.
- **Approve is greyed out:** the reason is written under the button. Usually it's `DSGN_APPROVAL` or a typing mistake in the project's `.env`. The settings are explained in the [server's guide](../dsgn-mcp/README.md#settings).
- **"This design can't be shown":** the file has a mistake. The message says where, and **Open as text** lets you fix it.

## Develop

```bash
make vscode-build
make vscode-test
```

For a new version, raise the number, describe the change in `CHANGELOG.md` and build the package:

```bash
make vscode-version PART=minor   # patch for fixes, minor for new features
make vscode-package
```

The file format comes from `../dsgn-mcp/src/core`, through the `@dsgn/core` alias in `tsconfig.json`, `esbuild.mjs` and `vitest.config.mts`.

## License

[MIT](LICENSE). Icons: [Codicons](https://github.com/microsoft/vscode-codicons) by Microsoft, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
