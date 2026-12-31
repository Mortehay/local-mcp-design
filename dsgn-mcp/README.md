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

## Connect image generators

dsgn stores images but never makes them. Generators are separate entries in the same `.mcp.json`, and Claude calls them directly. dsgn doesn't read that file.

Use the entry's name as `DSGN_IMAGE_FLOW`. Forge Assets, on this or another computer:

```json
"forge": {
  "type": "http",
  "url": "${FORGE_URL}",
  "headers": { "Authorization": "Bearer ${FORGE_TOKEN}" }
}
```

Set both variables where Claude Code starts, for example in `~/.bashrc`. Only the address changes when Forge moves:

```bash
export FORGE_URL='http://<address of Forge>:8765/mcp'
export FORGE_TOKEN='…'
```

If Forge is already connected under another name, such as `forge-assets`, keep that entry and set `DSGN_IMAGE_FLOW=forge-assets`.

Any other generator with an MCP server, for example for Gemini, gets its own entry in the same way, following its own guide. A generator without one can still be used by hand: save the image in the project. Never write a token into `.mcp.json`.

## Tools

Paths are relative to the project. Only `.dsgn` files inside it can be opened.

| Tool | Does |
|---|---|
| `get_workflow` | The settings, with the steps Claude should follow |
| `create_design` | Makes a new, empty `.dsgn` file. Never overwrites one |
| `list_screens` | Id, title, status, mockup and open notes of every screen |
| `get_screen` | One screen with all its notes, and its image's path and size |
| `create_screen` | Adds a draft screen |
| `update_screen` | Changes title, prompt, generator, image or code target |
| `add_annotation` | Adds a note with a box to the current image |
| `resolve_annotation` | Resolves or reopens a note |
| `set_status` | Sets draft, approved or implemented, in that order |
| `delete_screen` | Removes a screen. Its image files stay |

When a screen gets a new image, the earlier one is kept with its prompt and notes, and the screen becomes a draft again. Save every image under its own filename: overwriting a file also changes the history.

## The file

See [example/example.dsgn](example/example.dsgn). Rules worth knowing:

- Unknown fields are refused, so typing mistakes don't go unnoticed.
- `mockupPath` is relative to the `.dsgn` file.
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
