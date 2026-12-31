import type { Finding } from "../schemas/scan";

export function firstToGo(findings: readonly Finding[], today = new Date()): (Finding & { date: string; days: number }) | null {
  const from = today.toISOString().slice(0, 10);
  const [next] = findings
    .flatMap((finding) => (finding.date && finding.date > from && finding.status !== "rerouted" ? [{ ...finding, date: finding.date }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
  return next ? { ...next, days: Math.round((Date.parse(next.date) - Date.parse(from)) / 86_400_000) } : null;
}
