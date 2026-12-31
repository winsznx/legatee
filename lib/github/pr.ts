import type { PullRequestRef } from "../schemas/run";
import type { Trace } from "../trace/record";
import { installationFor, repoToken, splitRepo, withToken } from "./app";

export class PullRequestError extends Error {
  constructor(
    readonly reason: "not_installed" | "already_open" | "refused",
    message: string,
    readonly number: number | null = null,
  ) {
    super(message);
  }
}

export interface PullRequestDraft {
  repo: string;
  branch: string;
  title: string;
  body: string;
  commitMessage: string;
  files: (read: (path: string) => Promise<string | null>) => Promise<Record<string, string>>;
}

export const branchPrefix = "legatee/";

export async function openPullRequest(draft: PullRequestDraft, trace: Trace): Promise<PullRequestRef> {
  const { repo, branch, title, body, commitMessage } = draft;
  const refuse = (reason: string) => {
    trace.guardrail({ rule: "pull_requests_only", subject: `${repo}:${branch}`, reason });
    return new PullRequestError("refused", reason);
  };
  const installation = await installationFor(repo);
  if (!installation) {
    const reason = `The App isn't installed on ${repo}, so no pull request can be opened there.`;
    trace.guardrail({ rule: "forks_only", subject: repo, reason });
    throw new PullRequestError("not_installed", reason);
  }
  const octokit = withToken(await repoToken(repo, installation, true));
  const at = splitRepo(repo);
  const { data: meta } = await octokit.rest.repos.get(at);
  if (!branch.startsWith(branchPrefix) || branch === meta.default_branch) throw refuse(`Refused to push to ${branch}: only ${branchPrefix} branches are written.`);

  const { data: open } = await octokit.rest.pulls.list({ ...at, state: "open", per_page: 100 });
  const existing = open.find((pull) => pull.head.ref.startsWith(branchPrefix) && pull.title === title);
  if (existing) throw new PullRequestError("already_open", `#${existing.number}`, existing.number);

  const { data: head } = await octokit.rest.git.getRef({ ...at, ref: `heads/${meta.default_branch}` });
  const parent = head.object.sha;
  const read = async (path: string): Promise<string | null> => {
    const { data } = await octokit.rest.repos.getContent({ ...at, path, ref: parent });
    return !Array.isArray(data) && data.type === "file" ? Buffer.from(data.content, "base64").toString("utf8") : null;
  };
  const files = await draft.files(read);
  const { data: base } = await octokit.rest.git.getCommit({ ...at, commit_sha: parent });
  const commit = await trace.tool(
    "github.commit",
    { repo, files: Object.keys(files).length, parent },
    async () => {
      const { data: tree } = await octokit.rest.git.createTree({
        ...at,
        base_tree: base.tree.sha,
        tree: Object.entries(files).map(([path, content]) => ({ path, mode: "100644" as const, type: "blob" as const, content })),
      });
      const { data } = await octokit.rest.git.createCommit({ ...at, message: commitMessage, tree: tree.sha, parents: [parent] });
      return data.sha;
    },
    { preview: (sha) => sha },
  );
  await trace.tool("github.branch", { repo, branch }, () => octokit.rest.git.createRef({ ...at, ref: `refs/heads/${branch}`, sha: commit }), {
    preview: () => branch,
  });
  const { data: pull } = await trace.tool(
    "github.pull",
    { repo, title, base: meta.default_branch },
    () => octokit.rest.pulls.create({ ...at, title, body, head: branch, base: meta.default_branch }),
    { preview: ({ data }) => data.html_url },
  );
  return { repo, number: pull.number, url: pull.html_url, branch, files: Object.keys(files).sort() };
}
