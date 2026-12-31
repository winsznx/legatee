export const standin = {
  slug: "banking77",
  oldModel: "gpt-4.1-mini-2025-04-14",
  baseModel: "Qwen/Qwen3.5-2B",
  directory: "data/heir/banking77",
} as const;

export const heirPrompt = (message: string) => `Sort this message to a bank's support chat into one intent.\n\n${message}`;
