const shortestStem = 4;

export function mentions(text: string, file: string): boolean {
  const name = file.split("/").at(-1) ?? file;
  const stem = name.replace(/\.[^.]+$/, "");
  return text.includes(name) || (stem.length >= shortestStem && new RegExp(`\\b${stem.replace(/[^\w]/g, "\\$&")}\\b`).test(text));
}

export const mentionedFirst = (files: readonly string[], text: string) =>
  files.toSorted((a, b) => Number(mentions(text, b)) - Number(mentions(text, a)));
