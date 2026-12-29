import { Sandbox } from "@vercel/sandbox";
import { sleep } from "workflow";
import { gitGrepPattern, idsInGrepOutput, type IdHit } from "@/lib/scan/ids";

interface Stamp {
  step: string;
  at: string;
  deployment: string | null;
}

async function stamp(step: string): Promise<Stamp> {
  "use step";
  return { step, at: new Date().toISOString(), deployment: process.env.VERCEL_DEPLOYMENT_ID ?? null };
}

export async function resumeGate() {
  "use workflow";
  const first = await stamp("first");
  const second = await stamp("second");
  await sleep("2m");
  const third = await stamp("third");
  return [first, second, third];
}

interface ScanResult {
  commit: string;
  hits: IdHit[];
  createMs: number;
  cloneMs: number;
  scanMs: number;
  activeCpuMs: number | null;
  blockedHostExit: number;
}

async function scanInSandbox(repo: string): Promise<ScanResult> {
  "use step";
  const started = Date.now();
  const sandbox = await Sandbox.create({
    persistent: false,
    timeout: 120_000,
    networkPolicy: { allow: ["github.com", "codeload.github.com"] },
  });
  const created = Date.now();
  try {
    const clone = await sandbox.runCommand("git", ["clone", "-q", "--depth", "1", `https://github.com/${repo}.git`, "/tmp/repo"]);
    if (clone.exitCode !== 0) throw new Error(await clone.stderr());
    const cloned = Date.now();
    const head = await sandbox.runCommand("git", ["-C", "/tmp/repo", "rev-parse", "HEAD"]);
    const grep = await sandbox.runCommand("git", ["-C", "/tmp/repo", "grep", "-nIzE", gitGrepPattern]);
    const hits = idsInGrepOutput(await grep.stdout());
    const scanned = Date.now();
    const blocked = await sandbox.runCommand("curl", ["-sS", "-m", "5", "-o", "/dev/null", "https://example.com"]);
    await sandbox.stop();
    return {
      commit: (await head.stdout()).trim(),
      hits,
      createMs: created - started,
      cloneMs: cloned - created,
      scanMs: scanned - cloned,
      activeCpuMs: sandbox.activeCpuUsageMs ?? null,
      blockedHostExit: blocked.exitCode,
    };
  } catch (error) {
    await sandbox.stop();
    throw error;
  }
}

export async function scanGate(repo: string) {
  "use workflow";
  return scanInSandbox(repo);
}
