import { DesignError } from "./design.js";
import type { Author } from "./schema.js";

const APPROVALS = ["human", "claude", "both"] as const;
export type Approval = (typeof APPROVALS)[number];

export interface Settings {
  /** A generator's name in .mcp.json, or manual, or ask. */
  imageFlow: string;
  forgeConcept: string | null;
  approval: Approval;
}

const RULES: Record<string, { ok: RegExp; allowed: string }> = {
  DSGN_IMAGE_FLOW: { ok: /^[a-z0-9_-]{1,64}$/i, allowed: "manual, ask, or the name of a generator in .mcp.json, like forge" },
  DSGN_FORGE_CONCEPT: { ok: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, allowed: "a Forge concept id, like flat-vector" },
  DSGN_APPROVAL: { ok: new RegExp(`^(?:${APPROVALS.join("|")})$`), allowed: APPROVALS.join(", ") },
};

function valueOf(raw: string): string {
  const text = raw.trim();
  const quoted = text.match(/^(["'])(.*?)\1\s*(?:#.*)?$/);
  return quoted ? quoted[2]!.trim() : text.replace(/(?:^|\s+)#.*$/, "");
}

/** Reads the DSGN_ lines of a .env file and nothing else. Throws if any of them is wrong. */
export function parseSettings(env: string): Settings {
  const found: Record<string, string> = {};
  const problems: string[] = [];
  for (const line of env.split(/\r?\n/)) {
    const [, name, raw] = line.match(/^\s*(?:export\s+)?(DSGN_\w*)\s*=(.*)$/) ?? [];
    if (name === undefined || raw === undefined) continue;
    const rule = RULES[name];
    const value = valueOf(raw);
    if (!rule) problems.push(`- ${name} is not a setting. The settings are ${Object.keys(RULES).join(", ")}.`);
    else if (value && !rule.ok.test(value)) problems.push(`- ${name} must be ${name === "DSGN_APPROVAL" ? "one of " : ""}${rule.allowed}.`);
    else found[name] = value;
  }
  if (problems.length) throw new DesignError(`The dsgn settings in .env need fixing:\n${problems.join("\n")}`);
  return {
    imageFlow: found.DSGN_IMAGE_FLOW || "forge",
    forgeConcept: found.DSGN_FORGE_CONCEPT || null,
    approval: (found.DSGN_APPROVAL || "both") as Approval,
  };
}

export function mayApprove({ approval }: Settings, who: Author): boolean {
  return approval === "both" || approval === (who === "llm" ? "claude" : "human");
}
