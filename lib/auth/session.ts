import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { z } from "zod";
import { seal, unseal } from "../guard/seal";

const Session = z.object({ login: z.string(), token: z.string() });
export type Session = z.infer<typeof Session>;

export const sessionCookie = "legatee_session";
export const stateCookie = "legatee_state";
const hours = 8;

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(value);
}

export async function writeSession({ login, token }: Session): Promise<void> {
  const jwt = await new SignJWT({ login, token: seal(token) })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("session")
    .setExpirationTime(`${hours}h`)
    .sign(secret());
  (await cookies()).set(sessionCookie, jwt, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: hours * 3600 });
}

export async function readSession(): Promise<Session | null> {
  const jwt = (await cookies()).get(sessionCookie)?.value;
  if (!jwt) return null;
  try {
    const { payload } = await jwtVerify(jwt, secret(), { audience: "session" });
    const session = Session.parse(payload);
    return { ...session, token: unseal(session.token) };
  } catch {
    return null;
  }
}

export async function signFor(audience: "operator" | "checkpoint", subject: string, minutes: number): Promise<string> {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setAudience(audience).setSubject(subject).setExpirationTime(`${minutes}m`).sign(secret());
}

export async function verifyFor(audience: "operator" | "checkpoint", token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { audience });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export const isOperator = async (request: Request) =>
  (await verifyFor("operator", request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "")) !== null;
