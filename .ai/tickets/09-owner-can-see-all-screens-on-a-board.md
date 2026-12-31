# Owner can see all screens on a board

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

A view that shows the mockups of all screens in a design side by side, like the overview in Pencil. The owner zooms and moves around to compare them, and clicks one to open it.

## Blocked By

`06-owner-can-manage-screens.md`

## Scope

- A switch between the board and the single screen.
- Every screen with its title, status, open note count and current mockup, in the order of the file.
- Zoom and pan as in the single view.
- Screens without an image show an outline in the viewport's size.
- Live updates that keep the zoom and position.

## Out Of Scope

- Moving, grouping or resizing screens, and any drawing.
- Note boxes on the board.
- Several designs on one board.

## Acceptance Criteria

- [x] All screens can be seen at once, and zooming in shows them sharply.
- [x] Clicking a screen, or Enter on it, opens it; going back keeps the board's zoom and position.
- [x] Images of different sizes keep their proportions and don't overlap.
- [x] A design with 50 screens stays smooth.
- [x] It works with the keyboard and in light, dark and high-contrast themes.

## Test Seam

The calculation of the layout, and the viewer in a real VS Code.

## Verification

- `make vscode-build && make vscode-test`
- By hand in VS Code with a small and a large design.

## Implementation Notes

- Reuse the zoom and pan of the single view.
- Uses only the images that are already in the project; no drawing engine.
- Zooming out to see 50 screens may need a smaller scale than the single view allows.

## Review Focus

- Memory and speed with many large images.

## Suggested Route

`human-ui-designer` for the interface, `implementation-agent`, then `code-review-swe`.
