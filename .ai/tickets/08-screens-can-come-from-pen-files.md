# Screens can come from .pen files

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

A screen remembers which frame of a `.pen` file it comes from. Claude exports that frame as a picture through Pencil's own MCP server and uses it as the mockup, and can do so again when the design changes.

## Blocked By

`07-garage-screen-trial.md`

## Scope

- An optional field on a screen, and on its earlier mockups, with the `.pen` file and the frame's id.
- `create_screen` and `update_screen` accept it; `get_screen` returns it.
- `get_workflow` and the README say how to export the frame and add it.
- The viewer shows the file and frame in the details.

## Out Of Scope

- Drawing `.pen` files in the viewer.
- Changing `.pen` files.
- Starting or shipping the Pencil MCP server. It is connected in `.mcp.json` like any other.

## Acceptance Criteria

- [x] The path is relative to the `.dsgn` file and must stay inside the project; a missing file is refused.
- [x] A frame id that is not in the file is refused, with a clear message.
- [x] A new export follows the normal mockup replacement: the earlier picture, its frame and its notes stay.
- [x] The viewer shows the file and frame.
- [x] A screen of `forge-and-fender.pen` in the game becomes a mockup with correctly spelled labels.
- [x] Existing `.dsgn` files still open.

## Test Seam

Core functions, the built image over stdio, and a small `.pen` file made for the tests.

## Verification

- `make build && make test`
- By hand with the game's `.pen` file and a connected Pencil.

## Implementation Notes

- Pencil's MCP server exports a frame with the Export operation of `execute` while VS Code or the app is open. Tried with two frames of the game's file: 0.6 s, exact labels. The command line, `@pen.dev/cli`, needs its own login; its export has not been tried.
- The game's file is JSON, version 2.28, about 3.5 MB: pages with frames that have an `id` and a `name`. Read only what is needed to find a frame.

## Review Focus

- Large or unusual `.pen` files.
- Path checks, as for mockups.

## Suggested Route

`pencil-design` for the export, `implementation-agent`, then `code-review-swe`.
