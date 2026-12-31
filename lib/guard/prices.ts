import { fineTuneBase } from "../schedule/classify";
import type { Usage } from "../schemas/replay";

interface Price {
  input: number;
  cached: number;
  output: number;
}

export const pricesReadOn = "2026-12-31";

const perMillionTokens: Record<string, Price> = {
  "gpt-4.1": { input: 2, cached: 0.5, output: 8 },
  "gpt-4.1-mini": { input: 0.4, cached: 0.1, output: 1.6 },
  "gpt-4o": { input: 2.5, cached: 1.25, output: 10 },
  "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 },
  "gpt-5.4-mini": { input: 0.75, cached: 0.075, output: 4.5 },
  "gpt-5.4-nano": { input: 0.2, cached: 0.02, output: 1.25 },
  "gpt-5.6-luna": { input: 0.2, cached: 0.02, output: 1.2 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.1-terra": { input: 1, cached: 0.05, output: 5 },
  "gpt-6.2-sol": { input: 2, cached: 0.1, output: 10 },
};

const fineTunedPerMillionTokens: Record<string, Price> = {
  "gpt-4.1": { input: 3, cached: 0.75, output: 12 },
  "gpt-4.1-mini": { input: 0.8, cached: 0.2, output: 3.2 },
  "gpt-4o": { input: 3.75, cached: 1.875, output: 15 },
  "gpt-4o-mini": { input: 0.3, cached: 0.15, output: 1.2 },
};

const undated = (model: string) => model.replace(/-\d{4}-\d{2}-\d{2}$/, "");

export function priceOf(model: string): Price | null {
  const base = fineTuneBase(model);
  return (base ? fineTunedPerMillionTokens[undated(base)] : perMillionTokens[undated(model)]) ?? null;
}

const charactersPerToken = 4;

export function estimateUsd(model: string, inputs: readonly string[], answers: readonly string[]): number | null {
  const tokens = (texts: readonly string[]) => Math.ceil(texts.reduce((sum, text) => sum + text.length, 0) / charactersPerToken);
  return costOf(model, { input: tokens(inputs), cached: 0, output: tokens(answers) });
}

export function costOf(model: string, usage: Usage): number | null {
  const price = priceOf(model);
  if (!price) return null;
  const fresh = usage.input - usage.cached;
  return (fresh * price.input + usage.cached * price.cached + usage.output * price.output) / 1_000_000;
}
