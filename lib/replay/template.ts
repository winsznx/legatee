const placeholder = /\{\{\s*([A-Za-z_][\w.]*)\s*\}\}/g;

export const fill = (template: string, values: Readonly<Record<string, string>>) =>
  template.replace(placeholder, (_, name: string) => values[name] ?? "");

export const variablesIn = (template: string) => [...new Set([...template.matchAll(placeholder)].map((match) => match[1] ?? ""))];

export const literalsIn = (template: string) => template.split(/\{\{\s*[A-Za-z_][\w.]*\s*\}\}/).map((part) => part.trim());

const squash = (text: string) =>
  text
    .replace(/\\n|\\t/g, " ")
    .replace(/\\(["'`\\])/g, "$1")
    .replace(/["'`]\s*(?:\+\s*)?\n\s*(?:\+\s*)?[rbfu]{0,2}["'`]/gi, "")
    .replace(/["'`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const shortestLiteral = 12;

export function missingLiteral(template: string, sources: readonly string[]): string | null {
  const squashed = sources.map(squash);
  const missing = literalsIn(template)
    .flatMap((literal) => literal.split("\n"))
    .map(squash)
    .filter((literal) => literal.length >= shortestLiteral)
    .find((literal) => !squashed.some((source) => source.includes(literal)));
  return missing ?? null;
}

export function locate(value: string, texts: Readonly<Record<string, string>>): { file: string; line: number } | null {
  const needle = value.trim();
  if (needle.length < 4) return null;
  for (const [file, text] of Object.entries(texts)) {
    const at = text.indexOf(needle);
    if (at >= 0) return { file, line: text.slice(0, at).split("\n").length };
  }
  return null;
}
