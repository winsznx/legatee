import python from "@ast-grep/lang-python";
import { parse, registerDynamicLanguage } from "@ast-grep/napi";
import { languageOf, type CallSite } from "../scan/callsites";
import { replacementIn } from "../replay/rejected";
import type { MigrationPatch, RejectedParam } from "../schemas/replay";

registerDynamicLanguage({ python });

const camel = (name: string) => name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function removeRejected(
  sites: readonly CallSite[],
  texts: Readonly<Record<string, string>>,
  rules: readonly RejectedParam[],
): MigrationPatch["parameters"] {
  const edits: MigrationPatch["parameters"] = [];
  for (const site of sites) {
    const text = texts[site.file];
    const language = languageOf(site.file);
    if (!text || !language) continue;
    const [argument, nameField] = language === "python" ? ["keyword_argument", "name"] : ["pair", "key"];
    const nodes = parse(language, text)
      .root()
      .findAll({ rule: { kind: argument } })
      .filter((node) => node.range().start.line + 1 >= site.line && node.range().end.line + 1 <= site.endLine);
    for (const rule of rules) {
      const node = nodes.find((candidate) => [rule.param, camel(rule.param)].includes(candidate.field(nameField)?.text() ?? ""));
      if (!node) continue;
      const lines = text.split("\n");
      const { start, end } = node.range();
      const passage = lines.slice(start.line, end.line + 1).join("\n");
      const replacement = replacementIn(rule.message);
      const lead = uniqueLead(text, lines, start.line, passage);
      const shared = { file: site.file, param: rule.param, reason: `${rule.model} rejects \`${rule.param}\`: ${rule.message}` };
      if (replacement) {
        const written = node.field(nameField)?.text() ?? "";
        const name = written === rule.param ? replacement : camel(replacement);
        edits.push({ ...shared, before: `${lead}${passage}`, after: `${lead}${passage.replace(node.text(), () => node.text().replace(written, name))}` });
        continue;
      }
      const alone = passage.trim().replace(/,$/, "") === node.text().trim();
      const kept = alone ? "" : passage.replace(new RegExp(`,?\\s*${escape(node.text())}`), "").replace(/\(\s*,\s*/, "(");
      edits.push({ ...shared, before: `${lead}${passage}${alone ? "\n" : ""}`, after: `${lead}${kept}` });
    }
  }
  return edits;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function uniqueLead(text: string, lines: readonly string[], from: number, passage: string): string {
  let lead = "";
  for (let line = from - 1; line >= 0 && text.split(lead + passage).length > 2; line -= 1) lead = `${lines[line]}\n${lead}`;
  return lead;
}
