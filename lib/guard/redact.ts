const keyShapes =
  /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|pt_live_[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|vercel_blob_rw_[A-Za-z0-9_]+)\b/g;
const urlLogin = /(https?:\/\/)[^\s/:@]+:[^\s/@]+@/g;
const privateKey = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;

export const redact = (text: string) =>
  text.replace(privateKey, (block) => `[redacted]${"\n".repeat(block.split("\n").length - 1)}`).replace(keyShapes, "[redacted]").replace(urlLogin, "$1[redacted]@");

export function redactDeep(value: unknown): unknown {
  if (typeof value === "string") return redact(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, redactDeep(inner)]));
  }
  return value;
}
