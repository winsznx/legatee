import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { stateCookie, writeSession } from "@/lib/auth/session";
import { exchangeCode } from "@/lib/github/user";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const jar = await cookies();
  const expected = jar.get(stateCookie)?.value;
  jar.delete({ name: stateCookie, path: "/api/auth/github" });
  const code = query.get("code");
  const session = expected && code && query.get("state") === expected ? await exchangeCode(code) : null;
  if (!session) redirect("/connect?error=sign_in");
  await writeSession(session);
  redirect("/connect");
}
