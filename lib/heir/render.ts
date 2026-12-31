import type { Message } from "../schemas/replay";

export function renderPrompt(prefix: string, turns: readonly Pick<Message, "role" | "content">[]): string {
  const spoken = prefix ? turns.filter((turn) => turn.role !== "system") : turns;
  return `${prefix}${spoken.map((turn) => turn.content).join("\n\n")}`;
}
