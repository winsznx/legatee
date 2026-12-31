import { createHash } from "node:crypto";
import { countUse } from "../store/queries";

export const visitorLimits = { scan: 10, rerun: 20, ask: 10, migrate: 10, estimate: 20, train: 2 } as const;
export const dailyLimits = { scan: 400, rerun: 100, ask: 400, migrate: 60, estimate: 200, train: 5 } as const;
export type LimitedAction = keyof typeof visitorLimits;

export type LimitResult = { allowed: true } | { allowed: false; scope: "visitor" | "day"; limit: number };

export function visitorId(request: Request): string {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return createHash("sha256").update(`${process.env.SESSION_SECRET ?? ""}:${address}`).digest("hex").slice(0, 16);
}

export async function takeTurn(action: LimitedAction, visitor: string, now = new Date()): Promise<LimitResult> {
  const hour = now.toISOString().slice(0, 13);
  if ((await countUse(`${action}:${visitor}`, hour)) > visitorLimits[action]) {
    return { allowed: false, scope: "visitor", limit: visitorLimits[action] };
  }
  if ((await countUse(`${action}:all`, hour.slice(0, 10))) > dailyLimits[action]) {
    return { allowed: false, scope: "day", limit: dailyLimits[action] };
  }
  return { allowed: true };
}
