/** stdout belongs to the MCP connection, so everything else goes to stderr. */
export function log(message: string, error?: unknown): void {
  const details = error === undefined ? "" : `: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`;
  process.stderr.write(`[dsgn] ${message}${details}\n`);
}
