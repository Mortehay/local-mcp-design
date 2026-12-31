import { z } from "zod";

export const FORMAT_VERSION = "0.1.0";

const id = (prefix = "") => {
  const example = `${prefix}${prefix ? "1" : "garage-main"}`;
  return z.string().max(64).regex(new RegExp(`^${prefix}[a-z0-9]+(?:-[a-z0-9]+)*$`), `use lower-case letters, digits and single dashes, like ${example}`);
};
export const ScreenId = id();
export const AnnotationId = id("ann-");
export const MockupId = id("mock-");

const text = z.string().trim().min(1, "must not be empty");
const side = z.number().int().positive();

/** Relative to the .dsgn file. Whether it stays inside the project is checked when the file is opened. */
const relativePath = (example: string) => text.refine((p) => !/^(?:[/\\]|[a-z][a-z0-9+.-]*:)/i.test(p), `must be a path relative to the .dsgn file, like ${example}`);
export const MockupPath = relativePath("./assets/garage-main.png");

/** The frame of a Pencil file that an image was exported from. */
export const PenFrame = z.strictObject({
  file: relativePath("./app.pen").refine((p) => /\.pen$/i.test(p), "must be a .pen file"),
  frame: text,
});

export const Viewport = z.strictObject({ width: side, height: side });
export const Box = z.strictObject({
  x: z.number().nonnegative(),
  y: z.number().nonnegative(),
  w: z.number().nonnegative(),
  h: z.number().nonnegative(),
});
export const Status = z.enum(["draft", "approved", "implemented"]);
export const Author = z.enum(["human", "llm"]);
export const NoteKind = z.enum(["code", "mockup"]);

export const Annotation = z.strictObject({
  id: AnnotationId,
  mockupId: MockupId.optional(),
  box: Box,
  note: text,
  kind: NoteKind.default("code"),
  author: Author,
  resolved: z.boolean().default(false),
});

export const PreviousMockup = z.strictObject({
  id: MockupId,
  mockupPath: MockupPath,
  prompt: z.string().optional(),
  generator: text.optional(),
  pen: PenFrame.optional(),
});

export const CodeTarget = z.strictObject({
  component: z.string().optional(),
  layoutNotes: z.string().optional(),
});

export const Screen = z
  .strictObject({
    id: ScreenId,
    title: text,
    status: Status.default("draft"),
    approvedBy: Author.optional(),
    mockupId: MockupId.optional(),
    mockupPath: MockupPath.optional(),
    prompt: z.string().optional(),
    generator: text.optional(),
    pen: PenFrame.optional(),
    previousMockups: z.array(PreviousMockup).default([]),
    annotations: z.array(Annotation).default([]),
    codeTarget: CodeTarget.optional(),
  })
  .superRefine((screen, ctx) => {
    const problem = (path: PropertyKey[], message: string) => ctx.addIssue({ code: "custom", path, message });

    if (!screen.mockupPath !== !screen.mockupId) problem(["mockupId"], "mockupId and mockupPath must be set together");
    if (screen.status === "draft" && screen.approvedBy) problem(["approvedBy"], "a draft can't have approvedBy");
    if (screen.status !== "draft" && !screen.approvedBy) problem(["approvedBy"], `a screen that is ${screen.status} needs approvedBy`);

    const mockups = [...screen.previousMockups.map((m) => m.id), ...(screen.mockupId ? [screen.mockupId] : [])];
    for (const repeated of duplicates(mockups)) problem(["previousMockups"], `mockup id "${repeated}" is used more than once`);
    for (const repeated of duplicates(screen.annotations.map((a) => a.id))) problem(["annotations"], `note id "${repeated}" is used more than once`);
    screen.annotations.forEach((a, i) => {
      if (a.mockupId && !mockups.includes(a.mockupId)) problem(["annotations", i, "mockupId"], `there is no mockup "${a.mockupId}" on this screen`);
    });
  });

export const Design = z
  .strictObject({
    version: z.literal(FORMAT_VERSION),
    name: text,
    viewport: Viewport,
    screens: z.array(Screen).default([]),
  })
  .superRefine((design, ctx) => {
    for (const repeated of duplicates(design.screens.map((s) => s.id))) ctx.addIssue({ code: "custom", path: ["screens"], message: `screen id "${repeated}" is used more than once` });
  });

export type Annotation = z.infer<typeof Annotation>;
export type Box = z.infer<typeof Box>;
export type NoteKind = z.infer<typeof NoteKind>;
export type Author = z.infer<typeof Author>;
export type Status = z.infer<typeof Status>;
export type PenFrame = z.infer<typeof PenFrame>;
export type Screen = z.infer<typeof Screen>;
export type Design = z.infer<typeof Design>;
export type Viewport = z.infer<typeof Viewport>;

function duplicates(ids: string[]): Set<string> {
  return new Set(ids.filter((value, i) => ids.indexOf(value) !== i));
}
