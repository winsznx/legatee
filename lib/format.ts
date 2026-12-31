const zone = { timeZone: "UTC" } as const;

export const longDate = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { ...zone, month: "short", day: "numeric", year: "numeric" });

export const stamp = (at: string) => {
  const moment = new Date(at);
  const day = moment.toLocaleDateString("en-GB", { ...zone, day: "numeric", month: "short", year: "numeric" });
  const time = moment.toLocaleTimeString("en-GB", { ...zone, hour: "2-digit", minute: "2-digit" });
  return `${day} ${time} UTC`;
};

export const providerNames = { openai: "OpenAI", anthropic: "Anthropic", google: "Google" } as const;

export const usd = (amount: number) => `$${amount.toFixed(amount < 0.01 && amount > 0 ? 4 : 2)}`;

export function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  return minutes < 60
    ? `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
