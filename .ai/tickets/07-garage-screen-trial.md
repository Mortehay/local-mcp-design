# The whole flow works in the game

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

One garage screen in `auto-orbit-service-game` goes from prompt to approved mockup, with Forge making the images and the owner using the viewer.

## Blocked By

`06-owner-can-manage-screens.md`

## Scope

- In the game project: a `.dsgn` file, mockup images, a local `.mcp.json` with dsgn and Forge, and `DSGN_` lines in `.env`.
- A Forge concept for the game's screens, based on `forge-and-fender` without "no text, no logo", if the owner wants one.
- One mockup, at least one mockup note, a second mockup, one code note and an approval.
- Corrections to the READMEs, and the real commands in `.ai/commands.md` if the owner agrees.

## Out Of Scope

- Changing the game's code. The code note stays open for later work there.
- Changing Forge's code.
- Setting up a Gemini or OpenAI connection.

## Acceptance Criteria

- [ ] Setup works by following only the READMEs.
- [ ] Claude makes the image through Forge, downloads it into the project and adds it to the screen.
- [ ] The second mockup keeps the first with its prompt and notes, and returns the screen to draft.
- [ ] The owner sees each change in the viewer without reloading.
- [ ] The owner approves the screen, and the file records it.
- [ ] With `DSGN_IMAGE_FLOW=manual`, Claude gives a prompt and waits for the owner's image.
- [ ] `FORGE_TOKEN` is in no file that Git tracks and in no output.
- [ ] Every criterion in the spec is checked, and failures are listed.

## Test Seam

Not applicable: this is a trial by hand of the finished parts.

## Verification

- The spec's acceptance criteria, one by one.
- `git status` in the game project shows only the intended files.

## Implementation Notes

- Needs the owner: `FORGE_TOKEN` must be set in the environment that starts Claude Code.
- Ask before the first change in the game project, and before creating the Forge concept.
- Use 1280x720 for tries and 1920x1088 for the kept version.

## Review Focus

- Is the flow pleasant enough to use again? Write down what got in the way.

## Suggested Route

`implementation-agent` together with the owner, then `project-memory-curator`.
