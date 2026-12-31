import { gitGrepPattern, idsInGrepOutput, isScannable, type IdHit } from "./ids";
import { isSecretFile } from "./secrets";
import type { RepoSource } from "./source";
import type { SkippedFile } from "../schemas/scan";

export const maxFileBytes = 1_000_000;

export interface Inspection {
  commit: string;
  files: string[];
  skipped: SkippedFile[];
  hits: IdHit[];
  texts: Record<string, string>;
}

export async function inspect(source: RepoSource, { untracked = false } = {}): Promise<Inspection> {
  const [head, listing] = await Promise.all([
    source.git(["rev-parse", "HEAD"]),
    source.git(["ls-tree", "-r", "-l", "-z", "HEAD"]),
  ]);
  const listed = listing.stdout.split("\0").flatMap((entry) => {
    const [meta, file] = entry.split("\t");
    const [, type, , size] = meta?.split(/\s+/) ?? [];
    return file && type === "blob" ? [{ file, size: Number(size) }] : [];
  });
  const skipped: SkippedFile[] = [];
  const files: string[] = [];
  for (const { file, size } of listed) {
    if (isSecretFile(file)) skipped.push({ file, reason: "secret" });
    else if (size > maxFileBytes) skipped.push({ file, reason: "too_large" });
    else files.push(file);
  }
  const readable = new Set(files);
  const grep = await source.git(["grep", ...(untracked ? ["--no-index", "--exclude-standard"] : []), "-nIzE", gitGrepPattern]);
  const hits = idsInGrepOutput(grep.stdout).filter((hit) => untracked || readable.has(hit.file));
  const hitFiles = [...new Set(hits.map((hit) => hit.file))];
  const texts = Object.fromEntries(await Promise.all(hitFiles.map(async (file) => [file, await source.read(file)] as const)));
  return {
    commit: head.exitCode === 0 ? head.stdout.trim() : "",
    files: untracked ? hitFiles : files.filter(isScannable),
    skipped,
    hits,
    texts,
  };
}
