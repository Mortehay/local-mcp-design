# Project Context

Status: specified, not built yet. Full contract: `.ai/specs/dsgn-v1/spec.md`.

## Purpose

dsgn keeps UI designs as `.dsgn` files in a project's Git repository, so a person and Claude can work on the same screens. It is for developers who build UI with Claude from mockup images. It is not a drawing tool.

## Architecture

- `dsgn-mcp/`: the file format, the file operations and a stdio MCP server that runs in Docker. Claude Code starts it from the `.mcp.json` of the project that uses it.
- `dsgn-vscode/`: a VS Code editor for `.dsgn` files. It bundles `dsgn-mcp/src/core/` and does not talk to the server.
- The `.dsgn` file is the only link between them. Both read and write it on disk.
- Images and `.dsgn` files live in the projects that use dsgn, not here.
- Image generators are outside. Claude calls Forge Assets (`../local-mcp-generator`) over its own MCP connection, or the owner makes images by hand.

## Constraints

- The host needs only Docker, Make and VS Code. Node runs in containers.
- Local files only: no cloud, accounts or SaaS dependency.
- dsgn never holds generator addresses, keys or tokens.
- The server reads only `DSGN_` lines from a project's `.env` and stays inside the mounted project.
- stdout of the server carries only MCP messages; logs go to stderr.
- `dsgn-mcp/src/core/` has no MCP or VS Code imports.

## Important paths

Planned; none of the code exists yet.

- Source: `dsgn-mcp/src/`, `dsgn-vscode/src/`
- Tests: beside each package
- Docs: `dsgn-mcp/README.md`, `dsgn-vscode/README.md`
- Config: root `Makefile`, `dsgn-mcp/Dockerfile`, `dsgn-mcp/docker-compose.yml`
