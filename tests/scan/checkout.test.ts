import { afterEach, expect, test, vi } from "vitest";
import { withCheckout } from "@/lib/scan/checkout";
import { inspect } from "@/lib/scan/inspect";
import { memoryTrace } from "../support";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@vercel/sandbox", () => ({ Sandbox: { create } }));

const done = (stdout = "") => ({ exitCode: 0, stdout: async () => stdout });

function sandbox() {
  const commands: string[][] = [];
  const runCommand = vi.fn(async (command: string | { cmd: string; args: string[] }, args: string[] = []) => {
    const line = typeof command === "string" ? [command, ...args] : [command.cmd, ...command.args];
    commands.push(line);
    return done(line.includes("ls-tree") ? "100644 blob abc 20\tsetup.py\0" : line[0] === "du" ? "12" : "");
  });
  const stop = vi.fn(async () => undefined);
  create.mockResolvedValue({ runCommand, stop, readFileToBuffer: async () => Buffer.from("") });
  return { commands, stop };
}

afterEach(() => create.mockReset());

test("a checkout runs git and du, nothing else, and reaches GitHub only", async () => {
  const { commands, stop } = sandbox();
  await withCheckout("owner/repo", null, memoryTrace().trace, (source) => inspect(source));
  const programs = commands.map(([program, ...args]) => (program === "timeout" ? args[1] : program));
  expect(new Set(programs)).toEqual(new Set(["git", "du"]));
  expect(commands.flat()).not.toContain("setup.py");
  expect(create.mock.calls[0]?.[0].networkPolicy).toEqual({ allow: ["github.com", "codeload.github.com"] });
  expect(stop).toHaveBeenCalledOnce();
});

test("the sandbox is stopped when the work fails", async () => {
  const { stop } = sandbox();
  await expect(withCheckout("owner/repo", null, memoryTrace().trace, () => Promise.reject(new Error("no")))).rejects.toThrow("no");
  expect(stop).toHaveBeenCalledOnce();
});
