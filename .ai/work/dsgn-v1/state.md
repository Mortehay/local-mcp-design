# dsgn v1: design files, MCP server and VS Code viewer
stage: build
updated: 2027-01-01
ticket: 07, in progress
decided:
- Scope is the user's master prompt (dsgn-mcp, dsgn-vscode, root Makefile), changed by the lines below
- Everything builds, tests and packages in Docker; no Node on the host
- .mcp.json mounts ${CLAUDE_PROJECT_DIR:-.}:/workspace, not ${workspaceFolder}; still to be tested through Claude Code
- Tools return mockup paths relative to the project, never /workspace paths
- Boxes use the image's own pixels, or the viewport when there is no image
- Viewer saves after each edit so external changes keep loading
- Each note is for code (default) or for the mockup; notes stay tied to the image they were drawn on
- Each screen keeps earlier images with prompt and generator
- dsgn never generates images; it stores results from any generator
- Project .env picks the flow: DSGN_IMAGE_FLOW=<connection name in .mcp.json>|manual|ask (default forge), DSGN_FORGE_CONCEPT; only DSGN_ lines are read
- Forge failure or poor result: Claude says so and offers manual, never switches silently
- Generators are connected in the project's .mcp.json, so Forge can be on any computer and others can be added; dsgn never reads that file
- MCP package is @modelcontextprotocol/server, because @modelcontextprotocol/sdk is in maintenance
- Project .env picks who can approve: DSGN_APPROVAL=human|claude|both (default both); the MCP server and the viewer both enforce it
- New mockup resets to draft; file records who approved; viewer uses VS Code theme colours; first trial in auto-orbit-service-game
- Forge's expand_prompt and imagine are not used for screens: they forbid writing in the picture
- Notes are drawn with an Add note button; plain dragging moves the image
- .pen files are linked, not drawn: a screen stores the file and frame id, and Claude exports through Pencil's MCP server, or `pen` (@pen.dev/cli) without it; a board with all screens is ticket 09
open:
- Local model instead of Claude: Qwen3.5-9B does the tool work but writes thin image prompts; Qwen3.6-35B-A3B and Qwen3.8-27B still to be tested while Forge is idle
- Owner still has to approve dsgn once through a project's own .mcp.json; tested so far by passing the same config to Claude Code directly
done: tickets 01 to 06, 08 and 09 committed; after the local model trial, a wrong image folder gets the right path suggested and update_screen names erased fields; nothing reviewed by anyone else; grilling; Forge examined and tried with 4 garage images: layout good, spelling unreliable at both sizes; spec in .ai/specs/dsgn-v1/spec.md; nine tickets in .ai/tickets/; project-context, domain, tech-stack and DESIGN filled in
next: ticket 07, the garage trial in auto-orbit-service-game (.mcp.json, .env, .ai/design/garage.dsgn are in place). It can start with a frame of forge-and-fender.pen, without Forge; the Forge part needs FORGE_URL and FORGE_TOKEN from the owner
