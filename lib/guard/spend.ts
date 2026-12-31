import { spentToday } from "../store/queries";

const capFrom = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const runCapUsd = () => capFrom("LEGATEE_RUN_CAP_USD", 1);
export const dailyCapUsd = () => capFrom("LEGATEE_DAILY_CAP_USD", 2);

export class SpendCapError extends Error {
  constructor(
    readonly scope: "run" | "day",
    readonly capUsd: number,
    readonly spentUsd: number,
  ) {
    super(`Spend cap of $${capUsd.toFixed(2)} reached at $${spentUsd.toFixed(2)}`);
  }
}

export type Payer = "legatee" | "owner";

export class Budget {
  private spentUsd: number;
  private constructor(
    readonly capUsd: number,
    alreadySpent: number,
    private todayUsd: number,
    private readonly ownKey: boolean,
  ) {
    this.spentUsd = alreadySpent;
  }

  static async open({ capUsd = runCapUsd(), spentUsd = 0, ownKey = false } = {}): Promise<Budget> {
    return new Budget(Math.min(capUsd, ownKey ? capUsd : runCapUsd()), spentUsd, await spentToday(), ownKey);
  }

  static fixed(capUsd: number, spentUsd = 0): Budget {
    return new Budget(capUsd, spentUsd, 0, false);
  }

  get spent(): number {
    return this.spentUsd;
  }

  get replayPayer(): Payer {
    return this.ownKey ? "owner" : "legatee";
  }

  check(payer: Payer = "legatee"): void {
    if (this.spentUsd >= this.capUsd) throw new SpendCapError("run", this.capUsd, this.spentUsd);
    if (payer === "legatee" && this.todayUsd >= dailyCapUsd()) throw new SpendCapError("day", dailyCapUsd(), this.todayUsd);
  }

  add(usd: number, payer: Payer = "legatee"): void {
    this.spentUsd += usd;
    if (payer === "legatee") this.todayUsd += usd;
  }
}
