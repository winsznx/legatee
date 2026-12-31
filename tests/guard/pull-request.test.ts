import { beforeEach, expect, test, vi } from "vitest";
import { openPullRequest, PullRequestError, type PullRequestDraft } from "@/lib/github/pr";
import { memoryTrace } from "../support";

const { installationFor, octokit } = vi.hoisted(() => {
  const answer = (data: unknown) => vi.fn(async (_: unknown) => ({ data }));
  return {
    installationFor: vi.fn(),
    octokit: {
      rest: {
        repos: { get: answer({ default_branch: "main" }), getContent: answer({ type: "file", content: "" }) },
        pulls: { list: answer([]), create: answer({ number: 7, html_url: "https://github.com/owner/repo/pull/7" }) },
        git: {
          getRef: answer({ object: { sha: "head" } }),
          getCommit: answer({ tree: { sha: "tree" } }),
          createTree: answer({ sha: "new-tree" }),
          createCommit: answer({ sha: "new-commit" }),
          createRef: answer({}),
        },
      },
    },
  };
});
vi.mock("@/lib/github/app", () => ({
  installationFor,
  repoToken: async () => "token",
  splitRepo: () => ({ owner: "owner", repo: "repo" }),
  withToken: () => octokit,
}));

const draft: PullRequestDraft = {
  repo: "owner/repo",
  branch: "legatee/gpt-4o-mini-to-gpt-6-luna-1",
  title: "Move gpt-4o-mini to gpt-6-luna",
  body: "",
  commitMessage: "Move",
  files: async () => ({ "a.py": "b" }),
};
const refusal = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => (error instanceof PullRequestError ? error.reason : error));

beforeEach(() => {
  vi.clearAllMocks();
  installationFor.mockResolvedValue(1);
});

test("a pull request is one commit on a new legatee branch, with no force and no merge", async () => {
  const pull = await openPullRequest(draft, memoryTrace().trace);
  expect(pull).toMatchObject({ number: 7, branch: draft.branch, files: ["a.py"] });
  expect(octokit.rest.git.createCommit).toHaveBeenCalledWith(expect.objectContaining({ parents: ["head"] }));
  expect(octokit.rest.git.createRef).toHaveBeenCalledWith(expect.objectContaining({ ref: `refs/heads/${draft.branch}` }));
  expect(octokit.rest.pulls.create).toHaveBeenCalledWith(expect.objectContaining({ head: draft.branch, base: "main" }));
});

test("a branch outside legatee/ is refused before anything is written", async () => {
  const { trace, guardrails } = memoryTrace();
  expect(await refusal(openPullRequest({ ...draft, branch: "main" }, trace))).toBe("refused");
  expect(octokit.rest.git.createRef).not.toHaveBeenCalled();
  expect((await guardrails())[0]?.rule).toBe("pull_requests_only");
});

test("a repo without the App gets nothing", async () => {
  installationFor.mockResolvedValue(null);
  const { trace, guardrails } = memoryTrace();
  expect(await refusal(openPullRequest(draft, trace))).toBe("not_installed");
  expect(octokit.rest.git.createTree).not.toHaveBeenCalled();
  expect((await guardrails())[0]?.rule).toBe("forks_only");
});

test("a second pull request for the same change is refused with the first one's number", async () => {
  octokit.rest.pulls.list.mockResolvedValueOnce({ data: [{ number: 5, title: draft.title, head: { ref: "legatee/other" } }] });
  expect(await refusal(openPullRequest(draft, memoryTrace().trace))).toBe("already_open");
  expect(octokit.rest.git.createRef).not.toHaveBeenCalled();
});
