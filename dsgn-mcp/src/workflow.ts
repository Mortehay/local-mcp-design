import { mayApprove, type Settings } from "./core/settings.js";

const COMMON_IMAGE_STEPS = [
  "Save every image in the project under a new filename. Never overwrite an earlier one.",
  "Then call update_screen with mockupPath, prompt and generator together, and resolve the mockup notes the new image really fixes.",
];

const FORGE_STEPS = (concept: string | null) => [
  "Write the full prompt yourself, up to 2000 characters, with every label in quotes. Don't use expand_prompt or imagine for screens: they forbid writing in the picture.",
  concept
    ? `Use the concept ${concept}. If its picture style says "no text", tell the owner that labels may suffer.`
    : "No concept is set. Choose one from concept_list that suits the project, or useHouseStyle: false, and tell the owner which.",
  "Call generate_image with kind background. Width and height must be multiples of 16: 1280x720 for tries, 1920x1088 instead of 1920x1080. To change a mockup made in Forge, give it as a reference, like garage-main@v001.",
  "Poll job_get until the job is done, then look at the versions with asset_get.",
  "Download original.png from its link with the header Authorization: Bearer $FORGE_TOKEN, taken from the environment. Never print the token.",
  "Never call asset_review because of a dsgn approval. Approving in Forge is for the owner only.",
];

const PENCIL_STEPS = [
  "If the screen is already drawn in a .pen file, export its frame instead of making an image. Never change or save the .pen file.",
  "Find the frame's id. If you only know its name, send the name as pen.frame to create_screen or update_screen: the answer lists the matching ids and changes nothing.",
  'With the connected MCP server pencil: open_document with the file:// uri of the .pen file, then execute with that uri and the input Export(["<frame id>"], "png", "<full path of the image folder>", { scale: 1 }). It writes <frame id>.png, over an earlier export, so export to an empty folder and move the image to a new filename. Close the document if you opened it.',
  "Without it: pen --in design/app.pen --export design/assets/garage-2.png --export-node <frame id>, if the owner has installed that command and logged in. Never ask for the login or the key. Otherwise ask the owner to export the frame in Pencil.",
  "Then call update_screen with mockupPath, pen and generator: pencil together.",
];

function imageSteps(flow: string): string[] {
  if (flow === "manual") return ["Don't call an image generator. Give the owner a full prompt and the size, and wait until they have saved the image in the project.", ...COMMON_IMAGE_STEPS];
  if (flow === "ask") return ["Ask the owner each time which connected generator to use, or whether they make the image by hand.", ...COMMON_IMAGE_STEPS];
  return [
    `Use the MCP server named ${flow}. If it isn't connected, doesn't answer or the image isn't good enough, say so and offer the other connected generators or the manual way. Never switch without asking.`,
    ...COMMON_IMAGE_STEPS,
  ];
}

const APPROVAL = {
  human: "Only the owner approves screens, in the dsgn viewer in VS Code. Don't try to approve, and don't edit the .dsgn file or .env to get around it.",
  claude: "You approve screens. Look at the mockup first and check that no mockup note is open.",
  both: "You or the owner may approve. Look at the mockup before you approve, and leave it to the owner when you are unsure.",
};

/** The settings with what they mean for Claude. */
export function workflow(settings: Settings) {
  const { imageFlow, forgeConcept, approval } = settings;
  const mayUseForge = imageFlow === "ask" || /forge/i.test(imageFlow) || (imageFlow !== "manual" && forgeConcept !== null);
  return {
    settings,
    youMayApprove: mayApprove(settings, "llm"),
    images: imageSteps(imageFlow),
    ...(mayUseForge ? { withForge: FORGE_STEPS(forgeConcept) } : {}),
    withPencil: PENCIL_STEPS,
    approval: APPROVAL[approval],
    coding: [
      "Write code only for an approved screen. Set it to implemented when the code is written.",
      "Apply the open code notes and resolve each one you have done.",
      "Never take UI text from the mockup, because its words may be misspelled. Use the prompt, the layout notes or the app's own texts.",
    ],
  };
}
