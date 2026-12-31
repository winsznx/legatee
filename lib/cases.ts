import type { Pair } from "./replay/run";

export interface CaseDefinition {
  slug: string;
  upstream: string;
  fork: string;
  licence: string;
  pair: Pair;
}

export const pipelineChangedAt = "2026-12-31T11:10:00.000Z";

export const caseDefinitions: readonly CaseDefinition[] = [
  {
    slug: "ask-py",
    upstream: "pengfeng/ask.py",
    fork: "winsznx/ask.py",
    licence: "MIT",
    pair: { provider: "openai", from: "gpt-4o-mini", to: "gpt-6-luna" },
  },
  {
    slug: "research-agent",
    upstream: "dbos-inc/research-agent-prototype",
    fork: "winsznx/research-agent-prototype",
    licence: "MIT",
    pair: { provider: "google", from: "gemini-2.5-flash", to: "gemini-3.5-flash-lite" },
  },
  {
    slug: "cairn",
    upstream: "smcady/Cairn",
    fork: "winsznx/Cairn",
    licence: "MIT",
    pair: { provider: "anthropic", from: "claude-sonnet-4-5-20250929", to: "claude-sonnet-5-6" },
  },
];

export const caseBySlug = (slug: string) => caseDefinitions.find((definition) => definition.slug === slug) ?? null;
