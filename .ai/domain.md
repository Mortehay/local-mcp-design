# Domain

Use these terms in specs, tickets, code names, tests, UI labels and docs.

## Terms

- **Design**: one `.dsgn` file. Holds a name, a viewport and screens.
- **Screen**: one page or view of the app being designed.
- **Mockup**: one raster image of a screen. A screen has one current mockup and any number of previous ones.
- **Note** (`annotation` in the file and code): a box on a mockup with text.
- **Code note**: a note that tells Claude what to change in the code. The default.
- **Mockup note**: a note that tells Claude what to change in the next image.
- **Generator**: what made an image, such as Forge, Gemini or ChatGPT.
- **Image flow**: how new images are made in a project: the name of a connected generator, `manual` or `ask`.
- **Connection**: a generator's entry in a project's `.mcp.json`, such as `forge`.
- **Code target**: the component file a screen is built in, with layout notes.
- **Forge**: the Forge Assets service in `../local-mcp-generator`.
- **Concept**: Forge's word for a named style. Not a dsgn term.

## Overloaded Words

| Word | Meaning A | Meaning B | Preferred Terms |
|---|---|---|---|
| approved | A dsgn screen is ready to code | The owner accepted an image in Forge | "approved screen"; "approved in Forge" |
| image version | A screen's earlier mockup | Forge's `name@v001` | "previous mockup"; "Forge version" |
| forge | The image service | The game Forge & Fender | "Forge"; "the game" |
| Claude | `claude` in `DSGN_APPROVAL` | `llm` in `.dsgn` files | Keep each value where it is |

## Actors And Scope

- **Owner** (`human`): the person using the viewer.
- **Claude** (`llm`): works through the MCP server.
- Settings apply to one project, from its own `.env`.

## Lifecycle And Statuses

- `draft`: being designed. Every new screen, and every screen that gets a new mockup.
- `approved`: ready to code. `DSGN_APPROVAL` decides who may set it.
- `implemented`: the code is written. Only possible after `approved`.
- Any screen can go back to `draft`, which removes the approval.

Notes are open or resolved, and can be reopened.

## Naming Guidance

- Screen ids: lower-case with dashes, such as `garage-main`.
- Note ids start with `ann-`, mockup ids with `mock-`.
- Every mockup image has its own filename.

## Related Decisions

See `.ai/specs/dsgn-v1/spec.md`.
