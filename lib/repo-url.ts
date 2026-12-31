const name = "[A-Za-z0-9_.-]+";
const pattern = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/(${name})/(${name}?)(?:\\.git)?(?:[/?#].*)?$`);

export function parseRepoUrl(input: string): string | null {
  const [, owner, repo] = input.trim().match(pattern) ?? [];
  return owner && repo && !/^\.+$/.test(repo) ? `${owner}/${repo}` : null;
}
