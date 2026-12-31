import { App, Octokit, RequestError } from "octokit";

const apiVersion = "2026-03-10";
const Versioned = Octokit.defaults({ request: { headers: { "x-github-api-version": apiVersion } } });

let app: App | null = null;

function githubApp(): App {
  if (app) return app;
  const { GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: key } = process.env;
  if (!appId || !key) throw new Error("The GitHub App isn't configured");
  app = new App({ appId, privateKey: key.replaceAll("\\n", "\n"), Octokit: Versioned });
  return app;
}

export function splitRepo(fullName: string): { owner: string; repo: string } {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) throw new Error(`Not a repo name: ${fullName}`);
  return { owner, repo };
}

export async function installationFor(fullName: string): Promise<number | null> {
  try {
    const { data } = await githubApp().octokit.rest.apps.getRepoInstallation(splitRepo(fullName));
    return data.id;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

export async function repoToken(fullName: string, installationId: number, write: boolean): Promise<string> {
  const access = write ? "write" : "read";
  const { data } = await githubApp().octokit.rest.apps.createInstallationAccessToken({
    installation_id: installationId,
    repositories: [splitRepo(fullName).repo],
    permissions: { contents: access, metadata: "read", ...(write && { pull_requests: "write" }) },
  });
  return data.token;
}

export const withToken = (token: string) => new Versioned({ auth: token });

export async function appSlug(): Promise<string> {
  const { data } = await githubApp().octokit.rest.apps.getAuthenticated();
  return data?.slug ?? "";
}
