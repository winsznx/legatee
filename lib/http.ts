import { z } from "zod";

export const refuse = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json({ error: { code, message } }, { status, headers });

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return schema.parse(await request.json());
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return null;
    throw error;
  }
}
