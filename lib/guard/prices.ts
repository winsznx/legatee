import type { Usage } from "../schemas/replay";

interface Price {
  input: number;
  cached: number;
  output: number;
}

export const pricesReadOn = "2026-12-31";

const perMillionTokens: Record<string, Price> = {
  "gpt-4.1-mini": { input: 0.4, cached: 0.1, output: 1.6 },
  "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.2-sol": { input: 2, cached: 0.2, output: 10 },
};

export function priceOf(model: string): Price | null {
  const base = model.startsWith("ft:") ? (model.split(":")[1] ?? model) : model;
  return perMillionTokens[base.replace(/-\d{4}-\d{2}-\d{2}$/, "")] ?? null;
}

export function costOf(model: string, usage: Usage): number | null {
  const price = priceOf(model);
  if (!price) return null;
  const fresh = usage.input - usage.cached;
  return (fresh * price.input + usage.cached * price.cached + usage.output * price.output) / 1_000_000;
}
