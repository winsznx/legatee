import python from "@ast-grep/lang-python";
import { Lang, parse, registerDynamicLanguage, type SgNode } from "@ast-grep/napi";
import type { CallKind } from "../schemas/replay";

registerDynamicLanguage({ python });

export interface CallSite {
  file: string;
  line: number;
  endLine: number;
  api: CallKind;
  callee: string;
  scope: { name: string | null; line: number; endLine: number };
}

const languages: Record<string, string> = {
  py: "python",
  ts: Lang.TypeScript,
  mts: Lang.TypeScript,
  cts: Lang.TypeScript,
  tsx: Lang.Tsx,
  js: Lang.JavaScript,
  mjs: Lang.JavaScript,
  cjs: Lang.JavaScript,
  jsx: Lang.Tsx,
};

const apis: [RegExp, CallKind][] = [
  [/\bchat\.completions\.(create|parse|stream)$/, "chat"],
  [/\bresponses\.(create|parse|stream)$/, "responses"],
  [/\bmessages\.(create|parse|stream)$/, "messages"],
  [/\b(generate_content|generate_content_stream|generateContent|generateContentStream)$/, "generateContent"],
  [/\b(embeddings\.create|embed_content|embedContent)$/, "embedding"],
];

const functionKinds = new Set([
  "function_definition",
  "function_declaration",
  "method_definition",
  "arrow_function",
  "function_expression",
]);

export const languageOf = (file: string) => languages[file.split(".").at(-1) ?? ""] ?? null;

export function callSites(file: string, text: string): CallSite[] {
  const language = languageOf(file);
  if (!language) return [];
  const callKind = language === "python" ? "call" : "call_expression";
  return parse(language, text)
    .root()
    .findAll({ rule: { kind: callKind } })
    .flatMap((node) => {
      const callee = node.field("function")?.text().replace(/\s+/g, "") ?? "";
      const api = apis.find(([pattern]) => pattern.test(callee))?.[1];
      if (!api) return [];
      const { start, end } = node.range();
      return [{ file, line: start.line + 1, endLine: end.line + 1, api, callee, scope: scopeOf(node) }];
    });
}

function scopeOf(node: SgNode): CallSite["scope"] {
  const owner = node.ancestors().find((ancestor) => functionKinds.has(String(ancestor.kind())));
  const { start, end } = (owner ?? node.getRoot().root()).range();
  return { name: owner?.field("name")?.text() ?? null, line: start.line + 1, endLine: end.line + 1 };
}

const embeddingId = /embedding/;

export function callKindAt(modelId: string, line: number, sites: readonly CallSite[]): CallKind {
  if (embeddingId.test(modelId)) return "embedding";
  const within = sites.find((site) => line >= site.line && line <= site.endLine);
  if (within) return within.api;
  const inScope = sites.find((site) => line >= site.scope.line && line <= site.scope.endLine);
  if (inScope) return inScope.api;
  const kinds = new Set(sites.filter((site) => site.api !== "embedding").map((site) => site.api));
  const [only] = kinds;
  return kinds.size === 1 && only ? only : "other";
}
