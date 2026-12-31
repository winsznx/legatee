import { expect, test } from "vitest";
import { inspect } from "@/lib/scan/inspect";
import type { RepoSource } from "@/lib/scan/source";

const files: Record<string, string> = {
  "package.json": `{"scripts":{"postinstall":"touch /tmp/owned"}}`,
  "src/ask.py": `client.chat.completions.create(model="gpt-4o-mini")`,
};

test("a repo is only listed, searched and read, whatever scripts it carries", async () => {
  const commands: string[][] = [];
  const reads: string[] = [];
  const source: RepoSource = {
    async git(args) {
      commands.push(args);
      if (args[0] === "rev-parse") return { stdout: "0123456\n", exitCode: 0 };
      if (args[0] === "ls-tree") {
        return { stdout: Object.entries(files).map(([file, text]) => `100644 blob abc ${text.length}\t${file}\0`).join(""), exitCode: 0 };
      }
      return { stdout: `src/ask.py\0${1}\0${files["src/ask.py"]}\n`, exitCode: 0 };
    },
    async read(file) {
      reads.push(file);
      return files[file] ?? "";
    },
  };
  const { hits } = await inspect(source);
  expect(hits).toEqual([{ modelId: "gpt-4o-mini", provider: "openai", file: "src/ask.py", line: 1 }]);
  expect(commands.map(([command]) => command).sort()).toEqual(["grep", "ls-tree", "rev-parse"]);
  expect(reads).toEqual(["src/ask.py"]);
});
