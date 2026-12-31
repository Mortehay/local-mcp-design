import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { DesignError } from "./design.js";

const WAIT_MS = 15_000;
const ABANDONED_MS = 10_000;

/** Keeps other dsgn servers, also those in other containers, and the viewer out of the file while the work runs. */
export async function withLock<T>(target: string, work: () => Promise<T>): Promise<T> {
  const lock = path.join(path.dirname(target), `.${path.basename(target)}.lock`);
  const giveUpAt = Date.now() + WAIT_MS;
  while (!(await take(lock))) {
    if (Date.now() > giveUpAt) throw new DesignError(`Something else is still changing ${path.basename(target)}. Nothing was saved; try again.`);
    await sleep(5 + Math.random() * 20);
  }
  try {
    return await work();
  } finally {
    await fs.rm(lock, { force: true });
  }
}

async function take(lock: string): Promise<boolean> {
  try {
    await fs.writeFile(lock, "", { flag: "wx" });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const age = await fs.stat(lock).then((s) => Date.now() - s.mtimeMs, () => 0);
  if (age > ABANDONED_MS) await fs.rm(lock, { force: true });
  return false;
}
