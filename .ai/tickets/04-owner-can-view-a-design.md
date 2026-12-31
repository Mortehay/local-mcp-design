# Owner can view a design in VS Code

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

Opening a `.dsgn` file shows its screens, the mockup with note boxes, and the details. Changes made by Claude appear at once. Read-only.

## Blocked By

`01-claude-can-open-a-design.md`

## Scope

- `dsgn-vscode` package: custom editor for `*.dsgn`, React webview, README, tests.
- Three panes as in the spec and `.ai/DESIGN.md`, with zoom and pan.
- Live updates that keep the selected screen and zoom.
- States: empty file, no screens, no image, missing image, invalid file with **Open as text**.
- Makefile: `vscode-install`, `vscode-build`, `vscode-test`, `vscode-package`, all in a Node container; `build` and `test` cover both packages.

## Out Of Scope

- Any editing, including **Create design** and **New Screen** (tickets 5 and 6).
- Browsing earlier images (ticket 6).

## Acceptance Criteria

- [x] `make vscode-package` makes a `.vsix` that installs in VS Code.
- [x] Note boxes sit in the right place at every zoom level and image size.
- [x] Clicking a box selects its note in the list, and the other way round.
- [x] Only notes for the current mockup are drawn. Other open notes are listed as belonging to an earlier image.
- [x] A change on disk appears without losing the selected screen or zoom. If the selected screen was deleted, the first one is selected.
- [x] An invalid file shows the problem and is not changed.
- [x] The panes work with the keyboard and in light, dark and high-contrast themes.
- [x] The webview loads images only from the workspace, under a strict content security policy.

## Test Seam

The messages between extension and webview, and the box position calculation.

## Verification

- `make vscode-build && make vscode-test && make vscode-package`
- By hand in VS Code: open `example.dsgn`, change it on disk, and check light and dark themes with screenshots. Needs the owner or a VS Code window.

## Implementation Notes

- Bundle `dsgn-mcp/src/core/` through one path alias; don't copy it.
- Build and package as the current user, so no root-owned files appear.
- The colours and details in `.ai/DESIGN.md` are starting choices. Show the owner this version before ticket 5.

## Review Focus

- Content security policy and image access.
- Box positions.
- Note text must be shown as text, never as HTML.

## Suggested Route

`human-ui-designer` for the interface, `implementation-agent`, then `code-review-swe`.
