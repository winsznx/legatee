import { Sandbox } from "@vercel/sandbox";
import type { Trace } from "../trace/record";
import type { RepoSource } from "./source";

const folder = "/tmp/repo";
const cloneSeconds = 60;
const maxRepoKb = 200 * 1024;

export class CheckoutError extends Error {
  constructor(readonly reason: "private" | "too_large") {
    super(reason);
  }
}

class SandboxSource implements RepoSource {
  constructor(private readonly sandbox: Sandbox) {}

  async git(args: string[]) {
    const done = await this.sandbox.runCommand("git", ["-C", folder, ...args]);
    return { stdout: await done.stdout(), exitCode: done.exitCode };
  }

  async read(file: string) {
    const bytes = await this.sandbox.readFileToBuffer({ path: `${folder}/${file}` });
    return bytes?.toString("utf8") ?? "";
  }
}

export async function withCheckout<T>(repo: string, token: string | null, trace: Trace, work: (source: RepoSource) => Promise<T>): Promise<T> {
  const sandbox = await Sandbox.create({
    persistent: false,
    timeout: 180_000,
    networkPolicy: { allow: ["github.com", "codeload.github.com"] },
  });
  try {
    await trace.tool("repo.clone", { repo, depth: 1, network: ["github.com"] }, async () => {
      const url = `https://${token ? `x-access-token:${token}@` : ""}github.com/${repo}.git`;
      const clone = await sandbox.runCommand({
        cmd: "timeout",
        args: [String(cloneSeconds), "git", "clone", "-q", "--depth", "1", "--no-recurse-submodules", url, folder],
        env: { GIT_TERMINAL_PROMPT: "0", GIT_LFS_SKIP_SMUDGE: "1" },
      });
      if (clone.exitCode === 124) throw new CheckoutError("too_large");
      if (clone.exitCode !== 0) throw new CheckoutError("private");
      const size = await sandbox.runCommand("du", ["-sk", folder]);
      if (Number.parseInt(await size.stdout(), 10) > maxRepoKb) throw new CheckoutError("too_large");
      return `Cloned ${repo}`;
    });
    return await work(new SandboxSource(sandbox));
  } finally {
    await sandbox.stop();
  }
}
