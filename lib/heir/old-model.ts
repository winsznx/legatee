import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { HeirRecord } from "../schemas/heir";
import { standin } from "./standin";

export async function oldModelPrompt(heir: Pick<HeirRecord, "slug" | "heirPrefix">): Promise<string> {
  return heir.slug === standin.slug
    ? await readFile(join(process.cwd(), "data", "heir", "banking77", "system-prompt.txt"), "utf8")
    : heir.heirPrefix.trim();
}
