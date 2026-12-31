import { z } from "zod";
import { withToken } from "./app";

const TokenReply = z.looseObject({ access_token: z.string() });

export async function exchangeCode(code: string): Promise<{ login: string; token: string } | null> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: process.env.GITHUB_APP_CLIENT_ID, client_secret: process.env.GITHUB_APP_CLIENT_SECRET, code }),
    signal: AbortSignal.timeout(15_000),
  });
  const reply = TokenReply.safeParse(await response.json());
  if (!reply.success) return null;
  const { data } = await withToken(reply.data.access_token).rest.users.getAuthenticated();
  return { login: data.login, token: reply.data.access_token };
}

export interface InstalledRepo {
  fullName: string;
  private: boolean;
}

export async function installedRepos(userToken: string): Promise<InstalledRepo[]> {
  const octokit = withToken(userToken);
  const installations = await octokit.paginate(octokit.rest.apps.listInstallationsForAuthenticatedUser, { per_page: 100 });
  const lists = await Promise.all(
    installations.map((installation) =>
      octokit.paginate(octokit.rest.apps.listInstallationReposForAuthenticatedUser, { installation_id: installation.id, per_page: 100 }),
    ),
  );
  return lists.flat().flatMap((repo) => (repo.permissions?.push ? [{ fullName: repo.full_name, private: repo.private }] : []));
}

export const canUse = async (userToken: string, fullName: string) =>
  (await installedRepos(userToken)).some((repo) => repo.fullName.toLowerCase() === fullName.toLowerCase());
