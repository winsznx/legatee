import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

export interface RepoSource {
  git(args: string[]): Promise<{ stdout: string; exitCode: number }>;
  read(file: string): Promise<string>;
}

const run = promisify(execFile);
const maxBuffer = 256 * 1024 * 1024;

export class LocalSource implements RepoSource {
  readonly tracked: boolean;

  constructor(readonly root: string) {
    this.tracked = existsSync(join(root, ".git"));
  }

  async git(args: string[]) {
    try {
      const { stdout } = await run("git", ["-C", this.root, ...args], { maxBuffer });
      return { stdout, exitCode: 0 };
    } catch (error) {
      if (error instanceof Error && "code" in error && typeof error.code === "number") {
        return { stdout: "stdout" in error ? String(error.stdout) : "", exitCode: error.code };
      }
      throw error;
    }
  }

  read(file: string) {
    return readFile(join(this.root, file), "utf8");
  }
}
