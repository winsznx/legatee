import { writeFileSync } from "node:fs";
import { App } from "octokit";

process.loadEnvFile(".env");
const [owner, repo] = ["winsznx", "legatee-scratch"];
const installationId = 199634122;
const app = new App({
  appId: process.env.GITHUB_APP_ID ?? "",
  privateKey: (process.env.GITHUB_APP_PRIVATE_KEY ?? "").replaceAll("\\n", "\n"),
});
let calls = 0;
const { data: token } = await app.octokit.rest.apps.createInstallationAccessToken({
  installation_id: installationId,
  repositories: [repo],
  permissions: { contents: "write", pull_requests: "write", metadata: "read" },
});
calls += 1;
const octokit = await app.getInstallationOctokit(installationId);
octokit.hook.before("request", () => {
  calls += 1;
});
const at = { owner, repo };
const { data: meta } = await octokit.rest.repos.get(at);
const { data: head } = await octokit.rest.git.getRef({ ...at, ref: `heads/${meta.default_branch}` });
const { data: base } = await octokit.rest.git.getCommit({ ...at, commit_sha: head.object.sha });
const { data: tree } = await octokit.rest.git.createTree({
  ...at,
  base_tree: base.tree.sha,
  tree: [{ path: "gate-14-app.md", mode: "100644", type: "blob", content: "Written by the Legatee GitHub App.\n" }],
});
const { data: commit } = await octokit.rest.git.createCommit({
  ...at,
  message: "docs: gate 14 app check",
  tree: tree.sha,
  parents: [head.object.sha],
});
const branch = `legatee/gate-14-app-${commit.sha.slice(0, 7)}`;
await octokit.rest.git.createRef({ ...at, ref: `refs/heads/${branch}`, sha: commit.sha });
const { data: pull } = await octokit.rest.pulls.create({ ...at, title: "Gate 14 app check", head: branch, base: meta.default_branch, draft: true, body: "Opened by the Legatee App and closed by the same check." });
const { data: read } = await octokit.rest.pulls.get({ ...at, pull_number: pull.number });
await octokit.rest.pulls.update({ ...at, pull_number: pull.number, state: "closed" });
await octokit.rest.git.deleteRef({ ...at, ref: `heads/${branch}` });
const { data: repos } = await octokit.rest.apps.listReposAccessibleToInstallation();
const result = {
  permissions: token.permissions,
  pull: read.html_url,
  draft: read.draft,
  author: read.user?.login,
  calls,
  installedOn: repos.repositories.map(({ full_name, fork, private: hidden, default_branch }) => ({ full_name, fork, hidden, default_branch })),
};
writeFileSync("data/raw/gate/14-app.json", JSON.stringify(result, null, 2));
process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
