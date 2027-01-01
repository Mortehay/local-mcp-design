# dsgn-mcp

An MCP server that lets Claude Code create, read and change `.dsgn` files: UI designs kept as JSON in your project's Git repository. Each screen has a mockup image, notes drawn on it, a status and the code file it belongs to.

It runs in Docker, works only on local files and needs no network.

To view designs, draw notes and approve screens yourself, use the [VS Code extension](../dsgn-vscode/README.md). For an overview of both, see the [main README](../README.md).

## Set up

You need Docker and `make`.

1. In this repository, build the image:

   ```bash
   make mcp-build
   ```

2. Print the connection for your user:

   ```bash
   make print-mcp-config
   ```

3. Put the output in `.mcp.json` in the root of the project that has the designs. If the file exists, add only the `dsgn` part under `mcpServers`:

   ```json
   {
     "mcpServers": {
       "dsgn": {
         "command": "docker",
         "args": [
           "run", "-i", "--rm", "--network", "none",
           "--user", "1000:1000",
           "-v", "${CLAUDE_PROJECT_DIR:-.}:/workspace",
           "-w", "/workspace",
           "dsgn-mcp:latest"
         ]
       }
     }
   }
   ```

   `1000:1000` is your user and group id, so new files belong to you. `${workspaceFolder}` doesn't work here: Claude Code doesn't replace it.

4. Restart Claude Code in that project and approve the `dsgn` server when asked. `/mcp` should show it as connected.

## Use

Ask Claude in your own words. It picks the right tools:

| You want | Say, for example |
|---|---|
| Start a design | *Create design/app.dsgn for a 1280x720 app and add a login screen.* |
| Get a mockup | *Make a mockup for the login screen.* |
| Add your own image | *I saved design/assets/login-1.png. Use it for the login screen.* |
| Improve the mockup | *Make a new mockup for the login screen that fixes the open mockup notes.* |
| See what is left | *Which screens have open notes?* |
| Use a Pencil drawing | *Use the frame "Login" from design/app.pen as the mockup for the login screen.* |
| Get the code | *Write the code for the login screen.* Claude does this only for an approved screen |

In the VS Code extension, **Copy Claude Instruction** writes such a message for you, with the screen's status and open notes.

## Settings

Put these in `.env` in the root of the project that has the designs. All are optional, and a change counts at once, without a restart.

```bash
DSGN_IMAGE_FLOW=forge            # a generator's name in .mcp.json, or manual, or ask
DSGN_FORGE_CONCEPT=flat-vector   # which Forge style to use; leave out to let Claude choose
DSGN_APPROVAL=both               # who may approve a screen: human, claude or both
```

| Setting | Without it | Notes |
|---|---|---|
| `DSGN_IMAGE_FLOW` | `forge` | `manual`: Claude writes the prompt and you make the image. `ask`: Claude asks each time |
| `DSGN_FORGE_CONCEPT` | Claude chooses one and tells you | Many Forge styles say "no text", which is bad for screens with labels |
| `DSGN_APPROVAL` | `both` | `human`: you approve in the VS Code viewer, and Claude's tools refuse |

A wrong value or a misspelled `DSGN_` name is reported, and nothing can be approved until it is fixed. dsgn uses only the `DSGN_` lines and never shows or logs anything else from the file.

These settings prevent mistakes. They are not a lock: Claude can also edit project files without dsgn.

## Connect Forge to make images

dsgn stores images but never makes them. [Forge Assets](https://github.com/Mortehay/local-mcp-generator) is a separate MCP server that makes them on your own graphics card. It can run on this computer or another one in your network. Claude talks to both servers and passes the image from Forge to dsgn.

You need a running Forge. Its [connection guide](https://github.com/Mortehay/local-mcp-generator/blob/main/docs/mcp-connect.md) explains how to get a token and let another computer in.

1. Set Forge's address and token where Claude Code starts, for example in `~/.bashrc`:

   ```bash
   export FORGE_URL='http://<address of Forge>:8765/mcp'
   export FORGE_TOKEN='<your token>'
   ```

   The token is in Forge's own `.env`, or you create one for a person in Forge's Admin tab.

2. Put both servers in `.mcp.json` in the root of your project. Take the `dsgn` part from `make print-mcp-config`:

   ```json
   {
     "mcpServers": {
       "dsgn": {
         "command": "docker",
         "args": [
           "run", "-i", "--rm", "--network", "none",
           "--user", "1000:1000",
           "-v", "${CLAUDE_PROJECT_DIR:-.}:/workspace",
           "-w", "/workspace",
           "dsgn-mcp:latest"
         ]
       },
       "forge": {
         "type": "http",
         "url": "${FORGE_URL}",
         "headers": { "Authorization": "Bearer ${FORGE_TOKEN}" }
       }
     }
   }
   ```

   Leave `${FORGE_TOKEN}` as it is: Claude Code fills it in. Never write the token itself into this file.

3. Choose Forge in your project's `.env`. The value is the name used in `.mcp.json`:

   ```bash
   DSGN_IMAGE_FLOW=forge
   ```

4. Open a new terminal, so the variables are set, and start Claude Code from it. If you use VS Code, close all its windows and start it from that terminal with `code .`. Approve both servers; `/mcp` should show `dsgn` and `forge` as connected.

5. Ask for a mockup:

   > Make a mockup for the login screen in design/app.dsgn with Forge.

Claude then writes the prompt, starts the job in Forge, waits for it, saves the picture in your project and adds it to the screen. You can follow the job in the Queue tab of Forge's web page.

**Good to know**

- **Text in images is often misspelled.** Claude is told to take the words for the code from your app or the prompt, not from the picture.
- **Sizes** must be multiples of 16: use 1280x720, or 1920x1088 instead of 1920x1080.
- **Style:** Forge calls its styles concepts, and many of them say "no text". Set `DSGN_FORGE_CONCEPT` to one that suits screens, or ask Claude to use no house style.
- **Approving is separate.** Approving a screen in dsgn doesn't approve the picture in Forge.
- **Already connected with `claude mcp add`?** Keep that connection, skip the `forge` part above, and use its name, for example `DSGN_IMAGE_FLOW=forge-assets`. Still set `FORGE_TOKEN` as in step 1, because Claude needs it to download the picture.

**If Forge doesn't work**

| Problem | Try |
|---|---|
| `401`, or the image can't be downloaded | `FORGE_TOKEN` is missing or wrong. `[ -n "$FORGE_TOKEN" ] && echo set` shows whether it is set, without printing it |
| `403` | Forge doesn't allow this computer's address. Add it in Forge's Admin tab |
| No connection, or a timeout | Check the address, that Forge is running, and its firewall |

## Use screens drawn in Pencil

If a screen is already drawn in a `.pen` file of [Pencil](https://docs.pencil.dev), Claude can export that frame and use it as the mockup. The labels are then spelled exactly as in the drawing. dsgn remembers the file and the frame, so Claude can export it again when the drawing changes. dsgn never changes or draws `.pen` files.

1. Keep the `.pen` file inside your project.

2. Install Pencil's VS Code extension (`highagency.pencildev`) or its desktop app, and log in. Either one adds a connection named `pencil` to Claude Code. Restart Claude Code; `/mcp` should show it as connected.

3. Keep Pencil running, which for the extension means having a `.pen` file open in VS Code, and ask, for example:

   > Use the frame "Garage / One place" from design/app.pen as the mockup for the garage screen.

Claude finds the frame's id, exports it to a new image and adds it to the screen.

**Without VS Code or the app,** Pencil's [command line](https://docs.pencil.dev/for-developers/pen-cli) does the same. It needs Node.js 22.19 or newer and a login:

```bash
npm install -g @pen.dev/cli
pen login
pen --in design/app.pen --export design/assets/garage-1.png --export-node <frame id>
```

You can also export the frame by hand in Pencil and tell Claude where the image is.

A new export is a new mockup: the earlier image keeps its own frame and notes, and the screen becomes a draft again.

## Other generators

Any generator with an MCP server, for example for Gemini, gets its own entry in `.mcp.json`, following its own guide. Set `DSGN_IMAGE_FLOW` to the name of that entry.

Without an MCP server, use `DSGN_IMAGE_FLOW=manual`: Claude writes the prompt, you make the image anywhere and save it in the project, and Claude adds it to the screen.

## Tools

Paths are relative to the project. Only `.dsgn` files inside it can be opened.

| Tool | Does |
|---|---|
| `get_workflow` | The settings, with the steps Claude should follow |
| `create_design` | Makes a new, empty `.dsgn` file. Never overwrites one |
| `list_screens` | Id, title, status, mockup and open notes of every screen |
| `get_screen` | One screen with all its notes, and its image's path and size |
| `create_screen` | Adds a draft screen |
| `update_screen` | Changes title, prompt, generator, image, Pencil frame or code target, and says which fields it erased |
| `add_annotation` | Adds a note with a box to the current image |
| `resolve_annotation` | Resolves or reopens a note |
| `set_status` | Sets draft, approved or implemented, in that order |
| `delete_screen` | Removes a screen. Its image files stay |

When a screen gets a new image, the earlier one is kept with its prompt and notes, and the screen becomes a draft again. Save every image under its own filename: overwriting a file also changes the history.

## The file

See [example/example.dsgn](example/example.dsgn). Rules worth knowing:

- Unknown fields are refused, so typing mistakes don't go unnoticed.
- `mockupPath` is relative to the `.dsgn` file. If you give it from the project's folder by mistake, the error says which path to use.
- `pen` is optional: the `.pen` file, relative to the `.dsgn` file, and the id of the frame that the image was exported from.
- Note boxes are in the image's own pixels, or in viewport pixels when there is no image.
- While a file is being changed, a hidden `.name.dsgn.lock` file sits next to it. One left behind by a crash is cleaned up at the next change.
- `kind` is `code` for a change in the code, or `mockup` for a change in the next image.

## Develop

```bash
make mcp-test                       # types, tests, and a check of the finished image
make mcp-dev PROJECT=~/my-project   # run from source; MCP messages go in and out of the terminal
make mcp-clean                      # remove the images
```

`src/core/` holds the file format and file handling, without any MCP or VS Code code. Logs go to stderr, because stdout belongs to the MCP connection.

## If it doesn't connect

- **"Unable to find image":** run `make mcp-build`.
- **Permission denied on files:** the ids after `--user` must be yours. Run `make print-mcp-config` again.
- **Anything else:** `/mcp` in Claude Code shows the server's error.

## License

[MIT](../LICENSE)
