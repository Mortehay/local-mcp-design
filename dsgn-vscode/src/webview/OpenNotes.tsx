/** Shows nothing when no note is open. */
export function OpenNotes({ count }: { count: number }) {
  return count > 0 ? <span className="count" role="img" aria-label={`${count} open ${count === 1 ? "note" : "notes"}`} title="Open notes">{count}</span> : null;
}
