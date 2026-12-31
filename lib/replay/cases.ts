import { createHash } from "node:crypto";
import { z } from "zod";
import { AgentBlockedError } from "../agents/model";
import { collect, type Collected } from "../agents/collector";
import { mapLimit } from "../concurrency";
import type { Budget } from "../guard/spend";
import { callSites, type CallSite } from "../scan/callsites";
import type { CallKind, CallTemplate, ReplayCase } from "../schemas/replay";
import type { UncheckedSite } from "../schemas/run";
import type { Provider } from "../schemas/status";
import type { Trace } from "../trace/record";
import { checksFor } from "./checks";
import { fill, locate } from "./template";

export const casesPerSite = 12;

const kinds: Record<Provider, CallKind[]> = {
  openai: ["chat", "responses"],
  anthropic: ["messages"],
  google: ["generateContent"],
};

const sortKeys = (_: string, value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const sha = (value: unknown) => createHash("sha256").update(JSON.stringify(value, sortKeys)).digest("hex");
const JsonObject = z.record(z.string(), z.unknown());

export interface CaseSet {
  templates: CallTemplate[];
  cases: ReplayCase[];
  unchecked: UncheckedSite[];
  reused: number;
}

export const sitesFor = (provider: Provider, texts: Readonly<Record<string, string>>): CallSite[] =>
  Object.entries(texts).flatMap(([file, text]) => callSites(file, text).filter((site) => kinds[provider].includes(site.api)));

const scopeText = (site: CallSite, text: string) => text.split("\n").slice(site.scope.line - 1, site.scope.endLine).join("\n");

export function renderCase(
  template: CallTemplate,
  index: number,
  id: string,
  values: Record<string, string>,
  origin: Pick<ReplayCase, "origin" | "inputSource">,
): ReplayCase {
  const system = fill(template.system, values);
  const body = {
    api: template.api,
    messages: [
      ...(system.trim() ? [{ role: "system" as const, content: system }] : []),
      { role: "user" as const, content: fill(template.user, values) },
    ],
    tools: template.tools,
    responseFormat: template.responseFormat,
    params: template.params,
  };
  return { id, template: index, values, ...origin, source: template.source, ...body, checks: checksFor(body), hash: sha(body) };
}

function toTemplate(site: CallSite, scopeHash: string, collected: Collected): CallTemplate {
  return {
    source: { file: site.file, line: site.line },
    scope: site.scope.name,
    scopeHash,
    api: site.api,
    system: collected.system,
    user: collected.user,
    tools: collected.tools.map(({ name, description, parametersJson }) => ({
      name,
      description,
      parameters: JsonObject.parse(JSON.parse(parametersJson)),
    })),
    responseFormat: collected.responseSchemaJson
      ? { name: "answer", schema: JsonObject.parse(JSON.parse(collected.responseSchemaJson)) }
      : null,
    params: Object.fromEntries(collected.params.map(({ name, valueJson }) => [name, JSON.parse(valueJson)])),
  };
}

export async function buildCases(
  provider: Provider,
  texts: Readonly<Record<string, string>>,
  context: Readonly<Record<string, string>>,
  previous: Pick<CaseSet, "templates" | "cases"> | null,
  trace: Trace,
  budget: Budget,
): Promise<CaseSet> {
  const sites = sitesFor(provider, texts);
  const everything = { ...context, ...texts };
  const built = await mapLimit(sites, 3, async (site) => {
    const text = texts[site.file] ?? "";
    const scopeHash = sha(scopeText(site, text));
    const known = previous?.templates.findIndex((template) => template.scopeHash === scopeHash) ?? -1;
    const template = previous?.templates[known];
    if (previous && template) {
      const cases = previous.cases.filter((replay) => replay.template === known);
      return { template: { ...template, source: { file: site.file, line: site.line } }, cases, reused: cases.length };
    }
    try {
      const collected = await collect(site, text, context, casesPerSite, trace, budget);
      if (collected.unreachable) return { site, reason: collected.unreachable };
      return { template: toTemplate(site, scopeHash, collected), inputs: collected.inputs };
    } catch (error) {
      if (!(error instanceof AgentBlockedError)) throw error;
      return { site, reason: error.message };
    }
  });

  const set: CaseSet = { templates: [], cases: [], unchecked: [], reused: 0 };
  for (const part of built) {
    if ("reason" in part && part.site) {
      set.unchecked.push({ source: { file: part.site.file, line: part.site.line }, reason: part.reason });
      continue;
    }
    if (!("template" in part) || !part.template) continue;
    const { template } = part;
    const index = set.templates.push(template) - 1;
    const inputs = part.inputs?.map((input) => Object.fromEntries(input.map(({ name, value }) => [name, value]))) ?? part.cases?.map((replay) => replay.values) ?? [];
    set.reused += part.reused ?? 0;
    for (const values of inputs) {
      const places = Object.values(values)
        .filter((value) => value.trim())
        .map((value) => locate(value, everything));
      const fromRepo = places.length > 0 && places.every((place) => place !== null);
      const id = `case-${String(set.cases.length + 1).padStart(2, "0")}`;
      set.cases.push(
        renderCase(template, index, id, values, {
          origin: fromRepo ? "repo" : "generated",
          inputSource: places.find((place) => place !== null) ?? null,
        }),
      );
    }
  }
  return set;
}
