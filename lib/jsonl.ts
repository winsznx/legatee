import type { z } from "zod";

export class RowError extends Error {
  constructor(
    readonly line: number,
    readonly reason: string,
  ) {
    super(`Line ${line}: ${reason}`);
  }
}

export function parseJsonl<T>(text: string, schema: z.ZodType<T>): T[] {
  return text.split("\n").flatMap((line, index) => {
    if (!line.trim()) return [];
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch (error) {
      throw new RowError(index + 1, error instanceof Error ? error.message : String(error));
    }
    const row = schema.safeParse(json);
    if (!row.success) throw new RowError(index + 1, row.error.issues.map((issue) => issue.message).join(", "));
    return [row.data];
  });
}

export const toJsonl = (rows: readonly unknown[]) => rows.map((row) => `${JSON.stringify(row)}\n`).join("");
