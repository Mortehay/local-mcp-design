# Claude can change a design

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

Claude adds, updates and deletes screens, adds and resolves notes, and replaces a mockup without losing the earlier one.

## Blocked By

`01-claude-can-open-a-design.md`

## Scope

- Tools: `create_screen`, `update_screen`, `add_annotation`, `resolve_annotation`, `delete_screen`.
- Mockup replacement as one core function that the viewer can reuse.
- Atomic writes, one change at a time, repeated on new content if the file changed in between.

## Out Of Scope

- `set_status` and approval rules (ticket 3).
- Generating or downloading images.
- Tools to edit or delete a note: only the viewer does that in v1.

## Acceptance Criteria

- [x] A duplicate screen id is refused. New screens are always `draft`.
- [x] A new `mockupPath` moves the old image, prompt and generator to `previousMockups`, gives a new `mockupId`, sets `draft` and removes `approvedBy`.
- [x] Old notes keep their `mockupId`, and open ones still count.
- [x] Sending the same `mockupPath` again adds no history.
- [x] A `mockupPath` that is missing, absolute or outside the project is refused.
- [x] `add_annotation` gives a unique `ann-` id, defaults to author `llm` and kind `code`, and refuses a box outside the image.
- [x] Without an image, boxes are checked against the viewport.
- [x] Unknown fields in a patch are refused with a message naming them.
- [x] A failed change leaves the file as it was.
- [x] Deleting a screen leaves its images.

## Test Seam

Core functions for the rules; the built image over stdio for each tool.

## Verification

- `make mcp-build && make mcp-test`
- Two changes sent at the same moment both end up in the file.

## Implementation Notes

- Put the rules in core functions, not in tool handlers.
- Saved files use 2-space indent and end with a newline.

## Review Focus

- Data loss: failed writes, simultaneous changes, mockup history.
- Error messages Claude can act on.

## Suggested Route

`implementation-agent`, then `code-review-swe`.
