import { z } from "zod";
import { site } from "@/content/copy";
import { hasStore } from "./store/db";

export const refuse = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json({ error: { code, message } }, { status, headers });

export const refuseWithoutStore = () => (hasStore() ? null : refuse(503, "no_store", site.noStore));

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return schema.parse(await request.json());
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return null;
    throw error;
  }
}
