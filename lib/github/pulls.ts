import type { PullRequestRef } from "../schemas/run";
import { installationFor, repoToken, splitRepo, withToken } from "./app";
import { branchPrefix } from "./pr";

export async function pullFor(repo: string, runId: string): Promise<PullRequestRef | null> {
  const installation = await installationFor(repo);
  if (!installation) return null;
  const octokit = withToken(await repoToken(repo, installation, false));
  const at = splitRepo(repo);
  const { data } = await octokit.rest.pulls.list({ ...at, state: "all", per_page: 100 });
  const pull = data.find(({ head }) => head.ref.startsWith(branchPrefix) && head.ref.endsWith(`-${runId}`));
  if (!pull) return null;
  const files = await octokit.paginate(octokit.rest.pulls.listFiles, { ...at, pull_number: pull.number, per_page: 100 });
  return { repo, number: pull.number, url: pull.html_url, branch: pull.head.ref, files: files.map((file) => file.filename).sort() };
}
