import { fineTuneBase } from "../schedule/classify";
import type { Usage } from "../schemas/replay";

interface Price {
  input: number;
  cached: number;
  output: number;
}

export const pricesReadOn = "2026-12-31";
export const pricePages = [
  "https://developers.openai.com/api/docs/pricing",
  "https://platform.claude.com/docs/en/about-claude/pricing",
  "https://ai.google.dev/gemini-api/docs/pricing",
] as const;

const perMillionTokens: Record<string, Price> = {
  "gpt-6.3-astra": { input: 8, cached: 0.4, output: 40 },
  "gpt-6.2-astra": { input: 8, cached: 0.4, output: 40 },
  "gpt-6-astra": { input: 10, cached: 1, output: 50 },
  "gpt-6.2-sol": { input: 2, cached: 0.1, output: 10 },
  "gpt-6.1-sol": { input: 2, cached: 0.1, output: 10 },
  "gpt-6-sol": { input: 2, cached: 0.2, output: 10 },
  "gpt-6.1-terra": { input: 1, cached: 0.05, output: 5 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-5.6-sol": { input: 5, cached: 0.5, output: 30 },
  "gpt-5.6-terra": { input: 2, cached: 0.2, output: 12 },
  "gpt-5.6-luna": { input: 0.2, cached: 0.02, output: 1.2 },
  "gpt-5.5": { input: 5, cached: 0.5, output: 30 },
  "gpt-5.4": { input: 2.5, cached: 0.25, output: 15 },
  "gpt-5.4-mini": { input: 0.75, cached: 0.075, output: 4.5 },
  "gpt-5.4-nano": { input: 0.2, cached: 0.02, output: 1.25 },
  "gpt-5.2": { input: 1.75, cached: 0.175, output: 14 },
  "gpt-5.1": { input: 1.25, cached: 0.125, output: 10 },
  "gpt-4.1": { input: 2, cached: 0.5, output: 8 },
  "gpt-4.1-mini": { input: 0.4, cached: 0.1, output: 1.6 },
  "gpt-4o": { input: 2.5, cached: 1.25, output: 10 },
  "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 },
  "claude-fable-5-2": { input: 8, cached: 0.2, output: 40 },
  "claude-fable-5-1": { input: 10, cached: 0.25, output: 50 },
  "claude-fable-5": { input: 10, cached: 1, output: 50 },
  "claude-opus-5-6": { input: 4, cached: 0.2, output: 20 },
  "claude-opus-5-5": { input: 4, cached: 0.2, output: 20 },
  "claude-opus-5": { input: 5, cached: 0.5, output: 25 },
  "claude-opus-4-8": { input: 5, cached: 0.5, output: 25 },
  "claude-opus-4-7": { input: 5, cached: 0.5, output: 25 },
  "claude-opus-4-6": { input: 5, cached: 0.5, output: 25 },
  "claude-opus-4-5": { input: 5, cached: 0.5, output: 25 },
  "claude-sonnet-5-6": { input: 2, cached: 0.1, output: 10 },
  "claude-sonnet-5-5": { input: 2, cached: 0.1, output: 10 },
  "claude-sonnet-5": { input: 2, cached: 0.2, output: 10 },
  "claude-sonnet-4-6": { input: 3, cached: 0.3, output: 15 },
  "claude-haiku-5-5": { input: 0.5, cached: 0.05, output: 2.5 },
  "claude-haiku-4-5": { input: 1, cached: 0.1, output: 5 },
  "gemini-4-carbon": { input: 4, cached: 0.2, output: 20 },
  "gemini-4-neon": { input: 3, cached: 0.15, output: 15 },
  "gemini-helium": { input: 1.5, cached: 0.075, output: 7.5 },
  "gemini-4-hydrogen": { input: 1.5, cached: 0.075, output: 7.5 },
  "gemini-3.8-flash": { input: 1.5, cached: 0.15, output: 7.5 },
  "gemini-3.6-flash": { input: 1.5, cached: 0.15, output: 7.5 },
  "gemini-3.5-flash-lite": { input: 0.3, cached: 0.03, output: 2.5 },
  "gemini-3.1-pro-preview": { input: 4, cached: 0.4, output: 18 },
  "gemini-3.1-flash-lite": { input: 0.25, cached: 0.025, output: 1.5 },
  "gemini-3-flash-preview": { input: 0.5, cached: 0.05, output: 3 },
  "gemini-2.5-flash-lite": { input: 0.1, cached: 0.01, output: 0.4 },
};

const dearestListed: Price = { input: 30, cached: 30, output: 180 };

const fineTunedPerMillionTokens: Record<string, Price> = {
  "gpt-4.1": { input: 3, cached: 0.75, output: 12 },
  "gpt-4.1-mini": { input: 0.8, cached: 0.2, output: 3.2 },
  "gpt-4o": { input: 3.75, cached: 1.875, output: 15 },
  "gpt-4o-mini": { input: 0.3, cached: 0.15, output: 1.2 },
};

const undated = (model: string) => model.replace(/-(\d{4}-\d{2}-\d{2}|\d{8})$/, "");

export function priceOf(model: string): Price | null {
  const base = fineTuneBase(model);
  return (base ? fineTunedPerMillionTokens[undated(base)] : perMillionTokens[undated(model)]) ?? null;
}

const charactersPerToken = 4;

export function estimateUsd(model: string, inputs: readonly string[], answers: readonly string[]): number | null {
  const tokens = (texts: readonly string[]) => Math.ceil(texts.reduce((sum, text) => sum + text.length, 0) / charactersPerToken);
  return priceOf(model) && costOf(model, { input: tokens(inputs), cached: 0, output: tokens(answers) });
}

export function costOf(model: string, usage: Usage): number {
  const price = priceOf(model) ?? dearestListed;
  const fresh = usage.input - usage.cached;
  return (fresh * price.input + usage.cached * price.cached + usage.output * price.output) / 1_000_000;
}
