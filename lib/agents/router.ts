import type { AgentName, RouteDecision } from "../schemas/run";
import type { Provider } from "../schemas/status";
import { providerNames } from "../format";

export type AgentProvider = "openai" | "google";

export interface AgentModel {
  provider: AgentProvider;
  id: string;
}

export const models = {
  luna: { provider: "openai", id: "gpt-6-luna" },
  sol: { provider: "openai", id: "gpt-6.2-sol" },
  flashLite: { provider: "google", id: "gemini-3.5-flash-lite" },
  flash: { provider: "google", id: "gemini-3.6-flash" },
} as const satisfies Record<string, AgentModel>;

interface RoutingRow {
  agent: AgentName;
  job: string;
  model: string;
  rule: string;
  fallback: string | null;
}

export const routingTable: RoutingRow[] = [
  {
    agent: "Registrar",
    job: "Reads the three schedules and classifies every ID",
    model: "Code",
    rule: "A schedule row is used only when its snapshot hash is stored.",
    fallback: null,
  },
  {
    agent: "Surveyor",
    job: "Finds model IDs and call sites",
    model: "Code",
    rule: "An ID code can't place on any schedule is listed as Unknown ID, never guessed.",
    fallback: null,
  },
  {
    agent: "Collector",
    job: "Builds the replay set from prompts, tools and fixtures",
    model: models.luna.id,
    rule: "Every literal part of a prompt must be found in the call site's file, or the site gets no case.",
    fallback: models.sol.id,
  },
  {
    agent: "Runner",
    job: "Calls the old model and the successor for every case",
    model: "Code",
    rule: "One wait on a 429 for the stated time, then stop.",
    fallback: null,
  },
  {
    agent: "Examiner",
    job: "Decides each case",
    model: `Code, then ${models.flashLite.id} for OpenAI pairs or ${models.luna.id} for Google and Anthropic pairs`,
    rule: "A judge runs only when every code check passes and the texts differ. It never shares a provider with the pair.",
    fallback: `${models.flash.id}, or ${models.sol.id} for Google and Anthropic pairs`,
  },
  {
    agent: "Drafter",
    job: "Edits prompts for the cases that changed",
    model: models.sol.id,
    rule: "Edits only files in the inventory, and prompt text only for cases marked Changed or Broken.",
    fallback: models.luna.id,
  },
  {
    agent: "Testator",
    job: "Records the testament",
    model: "Code",
    rule: "Held-out rows are fixed by a seeded hash before any training row is chosen.",
    fallback: null,
  },
  {
    agent: "Tutor",
    job: "Checks the training file, starts the trainer and watches it",
    model: "Code",
    rule: "Every row keeps its origin.",
    fallback: null,
  },
  {
    agent: "Steward",
    job: "Serves the heir and runs the comparison",
    model: "Code",
    rule: "The same checks as the replay decide each held-out row.",
    fallback: null,
  },
  {
    agent: "Clerk",
    job: "Builds the branch and opens the pull request",
    model: "Code",
    rule: "Acts only after a person's press.",
    fallback: null,
  },
];

export function judgeFor(pair: Provider): AgentModel[] {
  return pair === "openai" ? [models.flashLite, models.flash] : [models.luna, models.sol];
}

export function judgeRule(model: string, pair: Provider): string {
  return `Examiner used ${model} because the pair under test is ${providerNames[pair]}, and a judge never shares a provider with the pair it judges.`;
}

export const ruleOf = (agent: AgentName) => routingTable.find((row) => row.agent === agent)?.rule ?? "";

export const codeStep = (
  agent: AgentName,
  step: string,
  rest: Partial<RouteDecision> = {},
): Omit<RouteDecision, "message" | "durationMs"> & Partial<RouteDecision> => ({
  step,
  agent,
  model: null,
  rule: ruleOf(agent),
  ...rest,
});
