import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { imageSizeFromFile } from "image-size/fromFile";
import { DesignError, formatDesign, parseDesign } from "./design.js";
import { withLock } from "./lock.js";
import { noFrame, readPen } from "./pen.js";
import type { Design, PenFrame } from "./schema.js";
import { parseSettings, type Settings } from "./settings.js";

const MAX_TRIES = 5;

const codeOf = (e: unknown) => (e as NodeJS.ErrnoException).code;

const REASONS: Record<string, string> = {
  EACCES: "permission denied",
  EPERM: "permission denied",
  EROFS: "the project is mounted read-only",
  EISDIR: "it is a folder",
  ENOTDIR: "part of the path is not a folder",
  ENOSPC: "the disk is full",
};

/** Turns an expected file system failure into a message without the full path. */
function fileProblem(action: string, file: string, e: unknown): unknown {
  const reason = REASONS[codeOf(e) ?? ""];
  return reason ? new DesignError(`Can't ${action} ${file}: ${reason}.`) : e;
}

/** Follows symlinks as far as the path exists. */
async function realPath(target: string): Promise<string> {
  try {
    return await fs.realpath(target);
  } catch (e) {
    if (codeOf(e) !== "ENOENT") throw e;
    const isBrokenLink = await fs.lstat(target).then(() => true, () => false);
    if (isBrokenLink) throw new DesignError("The path goes through a symlink that leads nowhere.");
    return path.join(await realPath(path.dirname(target)), path.basename(target));
  }
}

export interface Mockup {
  /** Relative to the project. */
  path: string;
  exists: boolean;
  size?: { width: number; height: number };
  problem?: string;
}

export interface FoundFrame {
  /** The .pen file, relative to the project. */
  path: string;
  frame: string;
  name?: string;
  problem?: string;
}

/** The .dsgn files and mockups of one project. Paths in and out are relative to its folder. */
export class Project {
  private lastChange: Promise<unknown> = Promise.resolve();

  private constructor(private readonly root: string) {}

  static async open(root: string): Promise<Project> {
    return new Project(await fs.realpath(root));
  }

  /** Read fresh each time, so a change in .env counts at once. */
  async settings(): Promise<Settings> {
    const target = await this.inside(".env");
    try {
      return parseSettings(await fs.readFile(target, "utf8"));
    } catch (e) {
      if (codeOf(e) === "ENOENT") return parseSettings("");
      throw fileProblem("read", ".env", e);
    }
  }

  async load(file: string): Promise<Design> {
    return parseDesign(await this.read(await this.designPath(file), file));
  }

  async create(file: string, design: Design): Promise<void> {
    const target = await this.designPath(file);
    try {
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, formatDesign(design), { flag: "wx" });
    } catch (e) {
      if (codeOf(e) === "EEXIST") throw new DesignError(`${file} already exists. Nothing was changed.`);
      throw fileProblem("create", file, e);
    }
  }

  /**
   * Applies a change to the newest content of the file. Changes run one after another, and a change is
   * applied again if someone else wrote the file in the meantime, so it must not have effects of its own.
   */
  change<T extends { design: Design }>(file: string, apply: (design: Design) => T | Promise<T>): Promise<T> {
    const result = this.lastChange.then(() => this.applyChange(file, apply));
    this.lastChange = result.catch(() => {});
    return result;
  }

  private async applyChange<T extends { design: Design }>(file: string, apply: (design: Design) => T | Promise<T>): Promise<T> {
    const target = await this.designPath(file);
    await this.read(target, file);
    try {
      return await withLock(target, async () => {
        for (let i = 0; i < MAX_TRIES; i++) {
          const before = await this.read(target, file);
          const result = await apply(parseDesign(before));
          if (await this.replace(target, file, before, formatDesign(result.design))) return result;
        }
        throw new DesignError(`${file} keeps being changed by something else. Nothing was saved; try again.`);
      });
    } catch (e) {
      throw fileProblem("save", file, e);
    }
  }

  /** Swaps the file in one step, so a reader never sees half of it. Returns false if it no longer holds `before`. */
  private async replace(target: string, file: string, before: string, after: string): Promise<boolean> {
    const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${randomUUID()}.tmp`);
    try {
      const { mode } = await fs.stat(target);
      await fs.writeFile(temporary, after, { flag: "wx", mode });
      if ((await fs.readFile(target, "utf8")) !== before) return false;
      await fs.rename(temporary, target);
      return true;
    } catch (e) {
      throw this.missing(file, e) ?? fileProblem("save", file, e);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  private async read(target: string, file: string): Promise<string> {
    try {
      return await fs.readFile(target, "utf8");
    } catch (e) {
      throw this.missing(file, e) ?? fileProblem("read", file, e);
    }
  }

  private missing(file: string, e: unknown): DesignError | undefined {
    return codeOf(e) === "ENOENT" ? new DesignError(`There is no file ${file}. Use create_design to make it.`) : undefined;
  }

  /** mockupPath is relative to the .dsgn file, as it is stored. */
  mockup(file: string, mockupPath: string): Promise<Mockup> {
    return this.image(path.join(path.dirname(file), mockupPath));
  }

  private async image(shown: string): Promise<Mockup> {
    let target: string;
    try {
      target = await this.inside(shown);
    } catch (e) {
      if (e instanceof DesignError) return { path: shown, exists: false, problem: e.message };
      throw e;
    }
    const found = await fs.stat(target).then((s) => s.isFile(), () => false);
    if (!found) return { path: shown, exists: false, problem: "There is no image at this path." };
    try {
      const { width, height, orientation = 1 } = await imageSizeFromFile(target);
      const turned = orientation >= 5;
      return { path: shown, exists: true, size: turned ? { width: height, height: width } : { width, height } };
    } catch {
      return { path: shown, exists: true, problem: "The file can't be read as an image." };
    }
  }

  /** The size of an image that must be usable. */
  async mockupSize(file: string, mockupPath: string): Promise<{ width: number; height: number }> {
    const { path: shown, size, problem } = await this.mockup(file, mockupPath);
    if (!size) throw new DesignError(`Can't use the mockup ${shown}: ${problem}${await this.suggestPath(file, mockupPath)}`);
    return size;
  }

  /** For a path that was given from the project's folder instead of the .dsgn file's. */
  private async suggestPath(file: string, mockupPath: string): Promise<string> {
    const { path: found, size } = await this.image(path.normalize(mockupPath));
    return size ? ` mockupPath is relative to the .dsgn file. Use "${path.relative(path.dirname(file), found)}".` : "";
  }

  /** pen.file is relative to the .dsgn file, as it is stored. */
  async penFrame(file: string, { file: penFile, frame }: PenFrame): Promise<FoundFrame> {
    const shown = path.join(path.dirname(file), penFile);
    try {
      const target = await this.inside(shown);
      if (path.extname(target).toLowerCase() !== ".pen") throw new DesignError(`${shown} leads to a file that is not a .pen file.`);
      const index = await readPen(target, shown);
      const found = index.get(frame);
      if (!found) throw new DesignError(noFrame(index, frame, shown));
      return { path: shown, frame, ...(found.name ? { name: found.name } : {}) };
    } catch (e) {
      const problem = codeOf(e) === "ENOENT" ? new DesignError(`There is no file ${shown}.`) : fileProblem("read", shown, e);
      if (problem instanceof DesignError) return { path: shown, frame, problem: problem.message };
      throw e;
    }
  }

  /** Throws if the frame can't be found. */
  async checkPenFrame(file: string, pen: PenFrame): Promise<void> {
    const { problem } = await this.penFrame(file, pen);
    if (problem) throw new DesignError(problem);
  }

  private async designPath(file: string): Promise<string> {
    if (path.extname(file) !== ".dsgn") throw new DesignError(`${file} is not a .dsgn file.`);
    const target = await this.inside(file);
    if (path.extname(target) !== ".dsgn") throw new DesignError(`${file} leads to a file that is not a .dsgn file.`);
    return target;
  }

  private async inside(file: string): Promise<string> {
    if (path.isAbsolute(file)) throw new DesignError("Use a path relative to the project, like design/app.dsgn.");
    if (file.includes("\0")) throw new DesignError("The path has a character that is not allowed.");
    const outside = () => new DesignError(`${file} is outside the project.`);
    const isInside = (target: string) => target.startsWith(this.root + path.sep);
    const target = path.resolve(this.root, file);
    if (!isInside(target)) throw outside();
    let real: string;
    try {
      real = await realPath(target);
    } catch (e) {
      throw fileProblem("open", file, e);
    }
    if (!isInside(real)) throw outside();
    return real;
  }
}
