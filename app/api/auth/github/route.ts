import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { stateCookie } from "@/lib/auth/session";
import { siteUrl } from "@/lib/site";

export async function GET() {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  if (!clientId) redirect("/connect?error=sign_in");
  const state = randomBytes(16).toString("hex");
  (await cookies()).set(stateCookie, state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/github", maxAge: 600 });
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${siteUrl()}/api/auth/github/callback`,
    state,
  });
  redirect(`https://github.com/login/oauth/authorize?${query}`);
}
