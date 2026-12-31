# Project settings control the workflow

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

The owner sets the image flow, Forge concept and approval rule in the project's `.env`. Claude can read them, and the server enforces approval and status order.

## Blocked By

`02-claude-can-change-a-design.md`

## Scope

- Reading `DSGN_IMAGE_FLOW`, `DSGN_FORGE_CONCEPT` and `DSGN_APPROVAL` on every call.
- Tools: `get_workflow`, `set_status`.
- Server instructions that tell Claude to call `get_workflow` before making an image, approving or coding a screen.
- README: the settings, how to add generators to `.mcp.json` (Forge here, Forge on another computer, another service), with `${FORGE_URL}` and `${FORGE_TOKEN}`, and the Forge and manual steps from the spec.

## Out Of Scope

- Calling Forge or any generator from dsgn.
- Shipping a Gemini or OpenAI connection.
- Reading `.mcp.json`.
- The viewer's approve button (ticket 6).

## Acceptance Criteria

- [x] `DSGN_IMAGE_FLOW` accepts `manual`, `ask` or any connection name, and `get_workflow` tells Claude to use that connection and to say so if it is missing.
- [x] A missing file or line gives `forge`, no concept and `both`.
- [x] An invalid value names the setting and its allowed values, and approvals are refused until it is fixed.
- [x] With `human`, `set_status` refuses to approve. With `claude` or `both`, it approves and records `llm`.
- [x] `draft` to `implemented` is refused. Going back to `draft` removes `approvedBy`.
- [x] `implemented` to `approved` follows the approval rule.
- [x] Approving with open mockup notes works and returns a warning.
- [x] Changing `.env` takes effect on the next call.
- [x] No other `.env` value appears in answers, errors or logs.
- [x] `get_workflow` says not to use Forge's `expand_prompt` or `imagine`, not to call `asset_review` because of a dsgn approval, and never to take UI text from a mockup.

## Test Seam

Core functions for settings and status rules; the built image over stdio with different `.env` files.

## Verification

- `make mcp-build && make mcp-test`
- A test `.env` with a fake secret, checked against all output.

## Implementation Notes

- Read only lines that start with `DSGN_`.
- The status and settings rules are reused by the extension, so keep them in `src/core/`.

## Review Focus

- Leaking secrets from `.env`.
- Approval must refuse when settings are invalid.

## Suggested Route

`implementation-agent`, then `code-review-swe`.
