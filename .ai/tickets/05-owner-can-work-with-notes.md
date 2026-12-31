# Owner can work with notes in the viewer

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

The owner drags a box on the mockup, writes a note, chooses code or mockup, and can later edit, resolve or delete it. Claude sees it at once.

## Blocked By

- `02-claude-can-change-a-design.md`
- `04-owner-can-view-a-design.md`

## Scope

- An **Add note** button, then dragging a box, with a small form for text and kind.
- Editing a note's text, kind and box; resolving, reopening and deleting it.
- Entering a box as numbers.
- Saving after each finished edit.

## Out Of Scope

- Moving or resizing boxes with handles: a box is redrawn or typed instead.
- Editing screens or approval (ticket 6).

## Acceptance Criteria

- [x] A new note is on disk at once with author `human` and the current `mockupId`, and `get_screen` returns it.
- [x] Boxes are stored in image pixels at any zoom, and are kept inside the image.
- [x] Escape or Cancel leaves the file unchanged. An empty note can't be saved.
- [x] A change by Claude while a note is being written keeps the text and doesn't undo Claude's change.
- [x] If the note's screen or mockup changed meanwhile, the viewer says so and keeps the text.
- [x] Undo in VS Code reverses a note edit.
- [x] Deleting asks first.
- [x] If saving fails, the viewer says so.

## Test Seam

The extension's message handling, using the latest document text.

## Verification

- `make vscode-build && make vscode-test`
- By hand: draw a note, let Claude add one while the form is open, then read both through the server.

## Implementation Notes

- Apply each edit with core functions to the latest text, then `WorkspaceEdit`, then save.
- The webview sends what to change, never a whole file.

## Review Focus

- Lost changes when both sides write.
- Coordinates at different zoom levels and screen scaling.

## Suggested Route

`implementation-agent`, then `code-review-swe`.
