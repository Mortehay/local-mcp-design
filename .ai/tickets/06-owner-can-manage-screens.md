# Owner can manage screens in the viewer

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

The owner creates and edits screens, approves them, looks at earlier images and copies a ready instruction for Claude.

## Blocked By

- `03-project-settings-control-the-workflow.md`
- `05-owner-can-work-with-notes.md`

## Scope

- **Create design** for an empty file and **New Screen**.
- Editing title, prompt, mockup path, generator, component and layout notes.
- Changing the status, following `DSGN_APPROVAL`.
- Earlier images with their own notes, read-only.
- **Copy Claude Instruction**.

## Out Of Scope

- Deleting screens in the viewer: not in the spec.
- Generating images.

## Acceptance Criteria

- [x] A new mockup path follows the same replacement rules as the server.
- [x] With `human` or `both`, approving records `human`. With `claude`, the button is disabled and visible text says why.
- [x] Invalid settings disable approval and show the problem.
- [x] The viewer shows who approved a screen, and warns about open mockup notes when approving.
- [x] `implemented` can't be chosen for a draft.
- [x] Earlier images show a clear read-only line and their own notes.
- [x] The copied text has the file path, screen id, status, code target and open notes grouped by kind with ids and boxes, and tells Claude to call `get_workflow` first.
- [x] A field being edited keeps its text when Claude changes the file.

## Test Seam

The extension's message handling, and the function that writes the instruction.

## Verification

- `make build && make test`
- By hand: approve a screen under each of the three settings, and paste a copied instruction into Claude Code.

## Implementation Notes

- Reuse the core functions for mockup replacement, settings and status.
- Read `.env` from the workspace folder that holds the `.dsgn` file.

## Review Focus

- Viewer and server must follow the same rules.
- Long prompts and notes in the layout.

## Suggested Route

`human-ui-designer` for the interface, `implementation-agent`, then `code-review-swe`.
