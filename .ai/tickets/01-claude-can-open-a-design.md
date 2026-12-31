# Claude can open a design

Spec: `.ai/specs/dsgn-v1/spec.md`

## What To Build

Claude Code starts the dsgn server in Docker from a project's `.mcp.json`, creates a `.dsgn` file, lists its screens and reads one.

## Blocked By

None.

## Scope

- `dsgn-mcp` package: TypeScript, tests, multi-stage Dockerfile, docker-compose.yml, README, `example.dsgn` with a small sample image.
- The complete file format from the spec, including `approvedBy`, `mockupId`, `generator`, `previousMockups` and note `kind`.
- Loading and saving files, with clear errors for invalid JSON and invalid fields.
- Tools: `create_design`, `list_screens`, `get_screen`.
- Path rules: only `.dsgn` files inside the project, checked after symlinks are resolved.
- Root Makefile: `help`, `mcp-build`, `mcp-test`, `mcp-dev`, `mcp-clean`, `print-mcp-config`, and `build` and `test` covering what exists.

## Out Of Scope

- Changing screens or notes (ticket 2).
- Reading `.env` (ticket 3).
- The VS Code extension (ticket 4).

## Acceptance Criteria

- [x] `make mcp-build` and `make mcp-test` pass without Node on the host.
- [x] `make print-mcp-config` prints valid JSON with the current user and group ids and `${CLAUDE_PROJECT_DIR:-.}:/workspace`.
- [x] Claude Code connects with that output and lists the three tools.
- [x] `create_design` makes a file owned by the host user and refuses to overwrite one.
- [x] `list_screens` counts open code notes and open mockup notes separately.
- [x] `get_screen` returns a project-relative mockup path, the image size, and whether the image exists. No answer contains `/workspace`.
- [x] Paths outside the project, including through `..` or a symlink, are refused.
- [x] stdout carries only MCP messages, also when a tool fails.

## Test Seam

Core functions directly, and the built image through a real MCP client over stdio.

## Verification

- `make mcp-build && make mcp-test`
- By hand: put the printed config in a scratch project, restart Claude Code, approve the server, and ask it to create and read a design. Needs the owner.

## Implementation Notes

- Keep pure schema and operations apart from the module that reads and writes files, all in `src/core/`.
- Use `@modelcontextprotocol/server` as the spec says. Check its current documentation before writing the server.
- The container needs no network. Test with `--network none`.
- If `${CLAUDE_PROJECT_DIR:-.}` does not work in Claude Code, stop and report it before building on it.

## Review Focus

- Path checks and symlinks.
- File format completeness: later tickets should not need to change it.
- File ownership.

## Suggested Route

`implementation-agent`, then `code-review-swe`.
