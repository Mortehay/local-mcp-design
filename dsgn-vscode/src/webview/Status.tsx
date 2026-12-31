import type { Status as ScreenStatus } from "@dsgn/core/schema";

const LOOK = {
  draft: { icon: "edit", word: "Draft" },
  approved: { icon: "check", word: "Approved" },
  implemented: { icon: "check-all", word: "Implemented" },
} as const;

export function Status({ status }: { status: ScreenStatus }) {
  const { icon, word } = LOOK[status];
  return <span className={`status ${status}`}><i className={`codicon codicon-${icon}`} aria-hidden /><span className="word">{word}</span></span>;
}
