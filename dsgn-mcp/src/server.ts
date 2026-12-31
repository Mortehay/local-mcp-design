import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { Project } from "./core/files.js";
import { log } from "./log.js";
import { createServer } from "./tools.js";

const stop = () => process.exit(0);
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

try {
  const project = await Project.open(process.cwd());
  serveStdio(() => createServer(project), { onerror: (e) => log("connection problem", e) });
  log("ready");
} catch (e) {
  log("could not start", e);
  process.exit(1);
}
