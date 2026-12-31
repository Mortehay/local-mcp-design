# Tech Stack

Planned for v1; nothing is installed yet. Exact versions are fixed by the lock files once they exist.

## Runtime

- Language: TypeScript, on Node 24 in Docker
- MCP server: `@modelcontextprotocol/server` over stdio, `zod` for validation
- Extension: VS Code Extension API (`CustomTextEditorProvider`), React webview, bundled with esbuild
- Tests: Vitest
- Packaging: `@vscode/vsce`
- Package manager: npm, run in containers. The host has no Node.

## Commands

The root `Makefile` will be the only entry point. The targets are listed in `.ai/specs/dsgn-v1/spec.md`.

## Conventions

- `dsgn-mcp/src/core/` is shared by both packages through one path alias. Never copy it.
- Rules about the file live in core functions, not in tool handlers or React components.
- Test core functions directly, and the server through a real MCP client against the built image.

## AI Setup engineering skills

- Shared: `.agents/skills/engineering-standards/SKILL.md`
- The TypeScript and React skills match this stack but are not installed.
