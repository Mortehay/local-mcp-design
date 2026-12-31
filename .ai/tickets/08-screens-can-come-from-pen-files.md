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

- [ ] The path is relative to the `.dsgn` file and must stay inside the project; a missing file is refused.
- [ ] A frame id that is not in the file is refused, with a clear message.
- [ ] A new export follows the normal mockup replacement: the earlier picture, its frame and its notes stay.
- [ ] The viewer shows the file and frame.
- [ ] A screen of `forge-and-fender.pen` in the game becomes a mockup with correctly spelled labels.
- [ ] Existing `.dsgn` files still open.

## Test Seam

Core functions, the built image over stdio, and a small `.pen` file made for the tests.

## Verification

- `make build && make test`
- By hand with the game's `.pen` file and a connected Pencil.

## Implementation Notes

- First check that Pencil's MCP server can export a frame to a file in the project. This has not been tested. If it can't, stop and report.
- The game's file is JSON, version 2.28, about 3.5 MB: pages with frames that have an `id` and a `name`. Read only what is needed to find a frame.

## Review Focus

- Large or unusual `.pen` files.
- Path checks, as for mockups.

## Suggested Route

`pencil-design` for the export, `implementation-agent`, then `code-review-swe`.
