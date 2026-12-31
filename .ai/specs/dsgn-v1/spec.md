# dsgn v1: design files, MCP server and VS Code viewer

Source: the owner's master prompt and the grilling session of 2026-12-31. Where they differ, this spec wins.

## Problem

Claude can write UI code, but there is no simple shared place that says what a screen should look like, what must change, and whether it is ready to code. Tools like pen.dev solve this with a drawing engine, which is more than this workflow needs.

## Goal

A `.dsgn` file in the project's Git repository holds each screen's mockup image, notes, status and target code. Claude reads and changes it through an MCP server. The owner views and annotates it in VS Code. Each sees the other's changes without reloading anything.

## Users / Actors

- **Owner**: draws notes, reviews mockups, edits screen details in the viewer.
- **Claude**: runs in a project that uses dsgn. Reads and changes `.dsgn` files through `dsgn-mcp`, calls image generators, writes the code.
- **Generator**: whatever made an image. Forge Assets is the default. Others are connected in `.mcp.json` or used by hand.

## Scope

1. `dsgn-mcp/`: schema, file operations, stdio MCP server, Dockerfile, docker-compose.yml, README, example file, tests.
2. `dsgn-vscode/`: custom editor for `*.dsgn` with a React webview, README, tests.
3. Root `Makefile`.

Everything builds, tests and packages in Docker. The host needs only Docker, Make and VS Code.

## Out Of Scope

- Drawing tools: vectors, layers, transforms, boolean paths, snapping.
- Cloud sync, accounts, or any SaaS dependency.
- Generating images inside dsgn. It holds no generator address, key or token.
- Building or shipping a Gemini or OpenAI connection. If the owner adds such an MCP server to `.mcp.json`, Claude can use it.
- Changes to the Forge Assets code.
- Drawing or changing `.pen` files. A screen can only be linked to a frame in one.

## User Stories

- I draw a box on the garage mockup, write "glow on hover" and leave it as a code note. Claude changes `GarageScreen.tsx` and resolves the note.
- I write "move the repair button left" as a mockup note. Claude makes a new image, and the old image and its notes stay viewable.
- I set `DSGN_APPROVAL=human` and know that Claude's tools can't approve a screen for me.
- I set `DSGN_IMAGE_FLOW=manual`, get a prompt from Claude, make the image in Gemini and save it in the project. Claude adds it to the screen.

## Domain Language

See `.ai/domain.md`. The important ones: *screen*, *mockup*, *code note*, *mockup note*, *generator*, *image flow*.

## Implementation Decisions

### File format, version 0.1.0

UTF-8 JSON, 2-space indent, newline at the end. Unknown fields are refused.

```json
{
  "version": "0.1.0",
  "name": "Example App - Garage UI",
  "viewport": { "width": 1280, "height": 720 },
  "screens": [
    {
      "id": "garage-main",
      "title": "Main Garage",
      "status": "draft",
      "mockupId": "mock-2",
      "mockupPath": "./assets/garage-main-2.png",
      "prompt": "Prompt that made this image",
      "generator": "forge",
      "previousMockups": [
        {
          "id": "mock-1",
          "mockupPath": "./assets/garage-main-1.png",
          "prompt": "Prompt that made the first image",
          "generator": "gemini"
        }
      ],
      "annotations": [
        {
          "id": "ann-k3f9x2",
          "mockupId": "mock-2",
          "box": { "x": 40, "y": 560, "w": 220, "h": 90 },
          "note": "Metallic brass repair button with glow on hover",
          "kind": "code",
          "author": "human",
          "resolved": false
        }
      ],
      "codeTarget": {
        "component": "src/screens/GarageScreen.tsx",
        "layoutNotes": "2-column grid, sticky bottom action bar"
      }
    }
  ]
}
```

| Field | Rule |
|---|---|
| `status` | `draft`, `approved` or `implemented` |
| `approvedBy` | `human` or `llm`. Present only when approved or implemented |
| `mockupPath` | Relative to the `.dsgn` file, inside the project. Absent until there is an image |
| `mockupId` | Set together with `mockupPath`, unique in the screen |
| `prompt` | May exist before the image does |
| `pen` | Optional `{ file, frame }`: the `.pen` file, relative to the `.dsgn` file, and the id of the frame the image was exported from. Checked when it is set |
| `generator` | Optional free text, such as `forge`, `gemini`, `chatgpt` |
| `previousMockups` | Oldest first; empty by default |
| annotation `kind` | `code` (default) or `mockup` |
| annotation `mockupId` | The image the box was drawn on. Absent if there was none |
| `box` | Numbers >= 0, in the image's own pixels. Without an image, in viewport pixels |
| ids | Unique: screens in the file, annotations and mockups in the screen |

The original draft had no `approvedBy`, `mockupId`, `generator`, `previousMockups` or `kind`. The version stays 0.1.0 because nothing has been released.

### Replacing a mockup

One core function does this for both the server and the viewer. When `mockupPath` changes:

1. The current image, prompt, generator and Pencil frame move to `previousMockups`.
2. The new image gets a new `mockupId`.
3. The status returns to `draft` and `approvedBy` is removed.
4. Existing notes keep their old `mockupId`. Open ones still count as open.

Every image needs its own filename. Overwriting a file in place would silently change history.

### Status rules

- `draft` to `approved`: only by someone `DSGN_APPROVAL` allows.
- `approved` to `implemented`: either side. `draft` to `implemented` is refused.
- `implemented` to `approved`: treated as an approval.
- Anything to `draft`: either side; removes `approvedBy`.
- New screens always start as `draft`.
- Approving with open mockup notes is allowed, with a warning.
- The server always records `llm` and the viewer always records `human`. If the owner says "approve it" in chat, the record says `llm`, because the server can't tell the difference.

### Project settings

Read from `.env` in the root of the project that uses dsgn, on every call, so changes need no restart. Only `DSGN_` lines are used; other values are never returned or logged.

| Setting | Values | Default |
|---|---|---|
| `DSGN_IMAGE_FLOW` | the name of a generator's entry in `.mcp.json`, or `manual`, or `ask` | `forge` |
| `DSGN_FORGE_CONCEPT` | a Forge concept id | none: Claude proposes one from `concept_list` |
| `DSGN_APPROVAL` | `human`, `claude`, `both` | `both` |

A missing file or line means the default. An invalid value or an unknown `DSGN_` name is an error that names the setting and what is allowed; approvals are refused until it is fixed. So a typing mistake never falls back to a looser default.

These settings prevent mistakes. They are not a security boundary: Claude can edit project files without dsgn.

### MCP tools

File paths are relative to the project. Only `.dsgn` files inside the project are accepted, including after symlinks are resolved. Paths in answers are relative to the project, because `/workspace/...` does not exist on the host.

| Tool | Does |
|---|---|
| `get_workflow()` | The three settings and what Claude should do under them |
| `create_design(file, name, viewport)` | Makes a new `.dsgn` file; refuses to overwrite |
| `list_screens(file)` | Id, title, status, mockup path, open code notes and open mockup notes |
| `get_screen(file, screenId)` | The full screen, project-relative mockup path, image size, whether the image exists |
| `create_screen(file, screen)` | Adds a draft; refuses a duplicate id |
| `update_screen(file, screenId, patch)` | Changes title, prompt, generator, mockupPath or codeTarget. A new mockupPath follows "Replacing a mockup" and must point to an existing image |
| `add_annotation(file, screenId, box, note, author, kind)` | Adds a note to the current mockup; author defaults to `llm`, kind to `code`. Refuses a box outside the image |
| `resolve_annotation(file, screenId, annotationId, resolved)` | Resolves or reopens a note |
| `set_status(file, screenId, status)` | Follows the status rules |
| `delete_screen(file, screenId)` | Removes the screen; image files stay |

`get_workflow` and `create_design` are additions to the original list. Without the first, Claude can't know the settings. Without the second, it can't start a design.

Errors say what was wrong and what is allowed. Logs go to stderr only.

### Image flow

dsgn only reports the flow. Claude carries it out.

Generators are connected in the project's `.mcp.json`, one entry each, next to dsgn. The entry holds the address, so Forge can run on this computer or another one, and a different service can be added, without any change to dsgn. dsgn never reads `.mcp.json`, because it may hold tokens. It therefore can't check that the named entry exists; Claude does, and says so if it is missing.

```json
{
  "mcpServers": {
    "forge": {
      "type": "http",
      "url": "${FORGE_URL:-http://192.168.0.217:8765/mcp}",
      "headers": { "Authorization": "Bearer ${FORGE_TOKEN}" }
    }
  }
}
```

- **A connection name**, such as `forge` or `gemini`: use that MCP server. If it is missing, offline or the image isn't good enough, say so and offer the other connections or the manual route. Never switch silently.
- **`manual`**: Claude writes the prompt. The owner makes the image and saves it in the project. Claude calls `update_screen`.
- **`ask`**: Claude asks which to use each time.

### Forge: what was found

Read from the Forge code and guides on 2026-12-31, then tried with one garage screen: two images at 1280x720 and two at 1920x1088, style off, kept in Forge as `dsgn-trial-garage-720` and `dsgn-trial-garage-1080`.

Trial result: the layout, look and button hierarchy are good enough to design from in all four. The large title and several labels are right, but every image has misspelled words ("Repier", "Third Piasse") and most drop or move a line. The larger size did not fix spelling. Once running, an image took about 7 s at 1280x720 and 16 s at 1920x1088.

**Words in a mockup are never the source for UI text.** Claude takes labels from the prompt, the layout notes or the app's own texts.

| Capability | Meaning for dsgn |
|---|---|
| `generate_image`, FLUX.2 klein 4B, about 10 s per 1024x1024 image once loaded | Good for quick tries |
| Width and height 256 to 2048, multiples of 16 | 1280x720 works. 1920x1080 does not; ask for 1920x1088. No crop is needed, because boxes use the image's own pixels |
| 1 to 8 versions per request | Ask for a few and choose |
| Up to 4 reference images: uploads or earlier versions such as `garage-main@v001` | The current mockup can guide the next. A reference guides; it does not guarantee an unchanged rest of the picture |
| 23 preset concepts plus Blank, and `concept_create` for new ones | Style can be chosen per project |
| Every version is kept with its prompt and seed | Images can be traced |
| Prompt up to 2000 characters | Room for a detailed screen |

Limits:

- There is no UI screen type. Use `background`: it adds no figure text.
- The `forge-and-fender` and `flat-vector` picture styles end with "no text, no logo". For screens with labels, use a UI concept without those words, or `useHouseStyle: false`.
- **Don't use `expand_prompt` or `imagine: true` for screens.** Their instructions forbid writing and letters in the picture and ask for one paragraph of 60 to 120 words. Claude writes the full prompt itself.
- Jobs are queued. Claude polls `job_get`.
- `asset_get` shows a preview of at most 768 px. The full `original.png` is a download that needs the token.
- Forge's own approval (`asset_review`) is for the owner only. `DSGN_APPROVAL` never applies to it, and Claude doesn't call it because of a dsgn approval.

Steps for Claude:

1. Write the full prompt, with every label in quotes.
2. Call `generate_image` with kind `background`, the concept and the size. Add the current mockup as a reference when changing it.
3. Poll `job_get`, then look at the versions with `asset_get`.
4. Download `original.png` into the project under a new filename, using `FORGE_TOKEN` from the environment. Never print the token.
5. Call `update_screen` with the path, prompt and generator `forge`.
6. Resolve the mockup notes the new image really fixes.

### Container and connection

- Multi-stage Node 24 Alpine image, running `node dist/server.js` as a non-root user. No network access is needed.
- `make print-mcp-config` fills in the current user and group ids, so files stay writable by the owner:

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

- `${workspaceFolder}` is not used. Claude Code's guide says unknown variables are left as text, and Docker refuses that text as a mount.
- The README also shows the Forge entry, with `${FORGE_TOKEN}` instead of the token itself.

### Code layout

- `dsgn-mcp/src/core/` has no MCP or VS Code imports. Schema and operations are pure; reading and writing files is a separate module there.
- The extension bundles that same source through one path alias. There is no copy. Splitting the repositories later means changing that alias.
- Changes are atomic writes, one at a time. A short-lived lock file next to the design keeps servers in other containers out. If something else, such as an editor, changed the file since it was read, the operation is repeated on the new content.

### Viewer

Three panes, using VS Code theme colours. Visual rules are in `.ai/DESIGN.md`.

- **Left**: screens with status and open note count, and **New Screen**.
- **All screens**, at the top of the list, shows the board: every screen with its image, title, status and open note count, in file order. All are drawn as wide as the viewport, so they can be compared. It only shows and opens screens; nothing is moved or drawn there.
- **Centre**: the image with zoom and pan, and note boxes. **Add note**, then dragging, draws a box and asks for the note and its kind. Without it, dragging moves the image. Earlier images can be selected; they show their own notes and are read-only.
- **Right**: title, status, mockup path, prompt, generator and code target; the note list with resolve, edit and delete; **Copy Claude Instruction**. For an image from Pencil, also the `.pen` file and frame.

Behaviour:

- Each finished edit is applied with `WorkspaceEdit` and saved at once, so outside changes keep loading.
- Edits are applied to the latest document text, never to an old copy held by the webview. The viewer takes the same lock file as the servers while it saves.
- Undo and redo in the viewer are saved at once too.
- An approval counts only for the image the owner was looking at. If it was replaced in the meantime, the viewer refuses.
- Outside changes keep the selected screen, zoom and any half-written note. If the selected screen was deleted, the viewer selects the first one.
- The approve button is disabled with an explanation when `DSGN_APPROVAL=claude`. An approved screen shows who approved it.
- Invalid files show the problem and an **Open as text** button, and are never overwritten. An empty file offers **Create design**.
- A missing image shows the path that wasn't found.
- **Copy Claude Instruction** copies the file path, screen id, status, code target and open notes grouped by kind, each with its id and box.
- The webview has a strict content security policy and can load images only from the workspace.

### Makefile

`help` (default), `mcp-build`, `mcp-test`, `mcp-dev`, `mcp-clean`, `vscode-install`, `vscode-build`, `vscode-test`, `vscode-package`, `build`, `test`, `print-mcp-config`. `vscode-test` is an addition, so that `make test` covers both packages. The `vscode-*` targets run in a Node container as the current user.

## Testing Decisions

| Seam | What is checked |
|---|---|
| Core functions | Schema, duplicate ids, notes, mockup replacement, status rules, settings, invalid JSON |
| MCP over stdio, against the built image | Every tool through a real client; stdout holds only protocol messages; files keep the owner's ids; paths outside the project are refused |
| Extension message handling | Edits change the document correctly, stale edits are safe, approval setting is respected |
| By hand in VS Code | Drawing, zoom and pan, live updates from Claude, light and dark themes |
| By hand in Claude Code | The printed `.mcp.json` connects and changes a file |

Automated tests inside a real VS Code window are left out of v1.

## Acceptance Criteria

- [ ] `make build` and `make test` pass on a computer without Node.
- [ ] Claude Code connects with the output of `make print-mcp-config` and lists the tools.
- [ ] A note added by Claude appears in the open viewer without losing the selected screen.
- [ ] A note drawn in the viewer is on disk at once, and `get_screen` returns it.
- [ ] Files changed by the container are owned by the host user.
- [ ] A new mockup keeps the old image, prompt and notes, and returns the screen to draft.
- [ ] With `DSGN_APPROVAL=human`, `set_status` refuses to approve; with `claude`, the viewer does.
- [ ] Changing `.env` takes effect on the next call.
- [ ] A broken `.dsgn` file gives a clear error in both places and is not overwritten.
- [ ] `make vscode-package` makes a `.vsix` that installs in VS Code.
- [ ] One garage screen in `auto-orbit-service-game` goes from prompt to approved mockup.

## Assumptions

- The first trial is in `auto-orbit-service-game`. It already ignores `.env` and `.mcp.json` in Git, so these settings stay personal there.
- `@modelcontextprotocol/server` is used instead of the master prompt's `@modelcontextprotocol/sdk`. The old package is in maintenance, with fixes promised for six months after 2026-07-27. Forge uses the new one too.
- One person works on a `.dsgn` file at a time, next to one or more Claude sessions.

## Open Questions

- Which concept suits the game's screens? Probably a new one based on `forge-and-fender` without "no text, no logo".

## Next Step

Split this spec with `to-tickets`. Suggested order: core and file format, MCP server and container, viewer reading, viewer editing, packaging and trial.
