import { redact } from "../guard/redact";
import type { Inspection } from "./inspect";
import { mentionedFirst } from "./mentions";
import type { RepoSource } from "./source";

const useful = /(^|\/)(tests?|__tests__|fixtures?|examples?|demos?|evals?|samples?|prompts?|instructions?|data|docs?)\/|(^|\/)readme[^/]*$|prompt/i;
const readable = /\.(md|txt|jsonl?|ya?ml|csv|py|tsx?|mjs|jsx?|toml|j2|jinja2?|tpl)$/i;
const maxFiles = 40;
const maxCharacters = 24_000;

export async function gatherContext(source: RepoSource, inspection: Inspection): Promise<Record<string, string>> {
  const candidates = inspection.files
    .filter((file) => useful.test(file) && readable.test(file) && !(file in inspection.texts))
    .sort((a, b) => a.length - b.length);
  const files = mentionedFirst(candidates, Object.values(inspection.texts).join("\n")).slice(0, maxFiles);
  const texts = await Promise.all(files.map(async (file) => [file, redact(await source.read(file)).slice(0, maxCharacters)] as const));
  return Object.fromEntries(texts);
}
