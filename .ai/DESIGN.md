# Design Contract

For the `dsgn-vscode` viewer. The owner agreed to VS Code theme colours and the three-pane layout; the finer details here are starting choices to check in the first working version.

## Product

- Product type: editor inside VS Code
- Primary users: developers building UI with Claude
- Core workflows: look at a mockup, draw a note, approve a screen, copy an instruction for Claude
- Density expectation: compact, like VS Code itself
- Target platforms: desktop VS Code
- Frontend stack: React webview, plain CSS with VS Code theme variables
- Existing design/animation dependencies: none

## Reference Priority

1. VS Code's own interface: side bar lists, settings forms, Problems panel.
2. This file and the spec in `.ai/specs/dsgn-v1/`.
3. Screenshots the owner gives.

Mockups made for other projects are content, never style references for the viewer.

## Existing UI Inventory

None yet.

## Visual Direction

- Personality: quiet tool; the mockup is the most visible thing on screen
- Variance: restrained
- Motion: almost none
- Light/dark mode: follows VS Code, including high contrast
- Layout: screen list, image, details. Side panes can be resized; the image takes the remaining space
- Borders: one-pixel theme borders between panes; no shadows
- Icons: VS Code codicons
- Avoid: own colour palette, gradients, cards inside panes, decorative badges

## Motion Contract

- Only feedback such as hover and selection, 100 ms or less.
- Zoom and pan follow the pointer directly.
- None when reduced motion is set.

## Foundations

- Colours: only `--vscode-*` variables. No fixed colour values.
- Code notes and mockup notes use two different theme colours and also a different icon and outline style.
- Resolved notes are muted. The selected note has a thicker outline.
- Box outlines must stay visible on both light and dark images.
- Typography: `--vscode-font-family` and `--vscode-font-size`; editor font for paths and ids.
- Spacing: 4 px steps; list rows about 22 px high, as in VS Code.

## Components

- Buttons: one primary button per pane at most. Delete is never primary and asks first.
- Forms: label above field; saves when the field is left or Enter is pressed. Prompt and layout notes are multi-line.
- Lists: one line per screen with title, status word and open note count.
- Board: images on the plain background with title and status below; no cards. Labels keep their size at every zoom, and very small screens show the status as an icon only.
- New note: a small form beside the box with text, kind, Save and Cancel. Escape cancels.
- Messages: inside the pane they concern.

## States

- Loading: keep the last content visible.
- Empty file: **Create design**. No screens: **New Screen**. No image: say so and show the viewport outline.
- Missing image: show the path that wasn't found.
- Invalid file: show the problem and **Open as text**.
- Previous mockup: a clear "Earlier image, read-only" line.
- Approval not allowed: disabled button with the reason in visible text.
- Long text: wraps in the details pane, is cut with an ellipsis in lists.
- Narrow window: the details pane moves below the image.

## Accessibility and Interaction

- Every action works from the keyboard, with a visible focus ring.
- Notes can be reached from the list as well as on the image.
- A box can be entered as numbers, for people who can't drag.
- Status and note kind are never shown by colour alone.

## Visual Acceptance Criteria

Before calling UI work complete, verify:

- It matches the density, spacing, typography, and action hierarchy of the chosen local examples.
- It reuses existing primitives/tokens before adding new styling.
- It does not invent a random card, icon-color, shadow, or gradient system.
- Color is semantic and restrained; accents communicate state or hierarchy.
- Tables/lists are decision-useful, not decorative.
- Primary and destructive actions have correct visual weight.
- Loading, empty, error, disabled, and permission states are handled when relevant.
- Keyboard, focus, contrast, zoom/reflow, touch, and non-hover behavior are checked when relevant.
- Motion has a product purpose, remains interruptible, avoids layout shift, and respects reduced-motion preferences.
- Screenshot verification was performed, or the reason it was not possible is stated.

## Screenshot Checks

- Desktop:
- Mobile/narrow:
- Dark mode:
- Important states checked:
- Keyboard/focus/contrast checked:
- Motion/reduced-motion checked:
- Performance/layout stability checked:
- Visible drift / remaining polish:
