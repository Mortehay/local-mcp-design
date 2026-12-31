# dsgn

Design app screens together with Claude Code, and keep the designs in your project's Git repository.

A `.dsgn` file is JSON that describes your screens. Each screen has a mockup image, notes drawn on that image, a status, and the code file it belongs to. Claude reads and changes the file through an MCP server. You see and edit the same file in VS Code.

![The viewer in VS Code: screens on the left, a mockup with note boxes in the middle, status and notes on the right](docs/viewer.png)

## How it works

1. You or Claude add a screen.
2. Claude gets a mockup image from an image generator you have connected, or writes a prompt and you make the image yourself.
3. You draw notes on the image. A **mockup note** is a change for the next image. A **code note** is a change for the code.
4. You approve the screen.
5. Claude writes the code, following the open code notes, and marks the screen as implemented.

A new image never replaces the old one: earlier images are kept with their prompts and notes, and the screen has to be approved again.

dsgn doesn't draw or generate anything itself. It isn't a replacement for Figma, and it has no cloud service or account.

## Parts

| Part | What it is | Guide |
|---|---|---|
| `dsgn-mcp` | The MCP server that gives Claude Code its design tools. Runs in Docker, without network access | [dsgn-mcp/README.md](dsgn-mcp/README.md) |
| `dsgn-vscode` | The VS Code extension where you view designs, draw notes and approve | [dsgn-vscode/README.md](dsgn-vscode/README.md) |

They share only the `.dsgn` file, so you can use either one alone.

Images come from a generator you connect yourself, such as [Forge Assets](https://github.com/Mortehay/local-mcp-generator), which runs on your own graphics card.

## Quick start

You need Docker, `make`, VS Code 1.100 or newer, and Claude Code. Node.js isn't needed: everything is built in Docker.

1. Build both parts and install the extension:

   ```bash
   git clone https://github.com/Mortehay/local-mcp-design.git
   cd local-mcp-design
   make mcp-build
   make vscode-package
   code --install-extension dsgn-vscode/dsgn-vscode.vsix
   ```

2. Print the connection, and put it in `.mcp.json` in the root of **your own project**:

   ```bash
   make print-mcp-config
   ```

3. Choose where images come from, in `.env` in your project:

   ```bash
   DSGN_IMAGE_FLOW=manual   # Claude writes the prompt, you make the image
   ```

   To let Claude make them with Forge, see [Make images with Forge](#make-images-with-forge).

4. Start Claude Code in your project, approve the `dsgn` server, and ask:

   > Create design/app.dsgn for a 1280x720 app, add a login screen and write a prompt for its mockup.

5. Open `design/app.dsgn` in VS Code.

The [server guide](dsgn-mcp/README.md) explains all settings, such as who may approve screens.

## Make images with Forge

[Forge Assets](https://github.com/Mortehay/local-mcp-generator) is a separate MCP server. With it, Claude makes the mockups itself and adds them to your screens.

1. Set `FORGE_URL` and `FORGE_TOKEN` where Claude Code starts, for example in `~/.bashrc`.
2. Add Forge next to `dsgn` in your project's `.mcp.json`:

   ```json
   "forge": {
     "type": "http",
     "url": "${FORGE_URL}",
     "headers": { "Authorization": "Bearer ${FORGE_TOKEN}" }
   }
   ```

3. Set `DSGN_IMAGE_FLOW=forge` in your project's `.env`.
4. Restart Claude Code from a new terminal and ask: *Make a mockup for the login screen with Forge.*

The [full steps](dsgn-mcp/README.md#connect-forge-to-make-images) cover the token, image sizes, styles and what to do when it doesn't connect.

## Use Pencil drawings

Screens that are already drawn in a `.pen` file can become mockups too. Claude exports the frame through Pencil, and the screen remembers which frame it came from. See the [steps](dsgn-mcp/README.md#use-screens-drawn-in-pencil).

## Commands

Run `make` to list them all.

| Command | Does |
|---|---|
| `make build` | Builds the server image and the extension |
| `make test` | Runs all tests |
| `make mcp-build` | Builds the server image, `dsgn-mcp:latest` |
| `make vscode-package` | Makes `dsgn-vscode/dsgn-vscode.vsix`, ready to install |
| `make print-mcp-config` | Prints the `.mcp.json` for your user |

## State of the project

This is an early version, 0.1.0, and the file format may still change. It has been tested on Linux only.

The specification and tickets are in [.ai/](.ai/).

## License

[MIT](LICENSE). The extension also contains icons from [Codicons](https://github.com/microsoft/vscode-codicons) by Microsoft, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
