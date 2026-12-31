import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

const run = promisify(execFile);
const wrappers = join(import.meta.dirname, "../../lib/heir/shadow");
const posted: { path: string; key: string | undefined; body: unknown }[] = [];
let folder: string;
let server: Server;

beforeAll(async () => {
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part));
    request.on("end", () => {
      posted.push({ path: request.url ?? "", key: request.headers.authorization, body: JSON.parse(text) });
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ choices: [{ message: { content: "heir says" } }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  folder = await mkdtemp(join(import.meta.dirname, ".shadow-"));
  const site = `http://127.0.0.1:${port}`;
  const config = { slug: "banking77", model: "banking77", heir: `${site}/v1`, shadow: `${site}/shadow`, cutover: "2027-01-14", sampleRate: 1 };
  await Promise.all([
    ...["legatee_shadow.py", "legatee-shadow.ts"].map((name) => copyFile(join(wrappers, name), join(folder, name))),
    writeFile(join(folder, "legatee.json"), JSON.stringify(config)),
  ]);
  vi.stubEnv("LEGATEE_HEIR_KEY", "heir-key");
});

afterAll(async () => {
  vi.useRealTimers();
  server.close();
  await rm(folder, { recursive: true });
});

const python = (today: string) =>
  run("python3", [
    "-c",
    `import datetime, sys, threading
sys.path.insert(0, sys.argv[1])
import legatee_shadow as wrapper
wrapper._today = lambda: datetime.date.fromisoformat("${today}")
print(wrapper.answer([{"role": "user", "content": "hi"}], lambda messages: "old says"))
for thread in threading.enumerate():
    if thread is not threading.current_thread(): thread.join()`,
    folder,
  ]).then(({ stdout }) => stdout.trim());

const typescript = async (today: string) => {
  vi.useFakeTimers({ now: new Date(`${today}T12:00:00Z`), toFake: ["Date"] });
  const wrapper = await import(/* @vite-ignore */ join(folder, "legatee-shadow.ts"));
  return wrapper.answer([{ role: "user", content: "hi" }], async () => "old says");
};

test.each([
  ["python", python],
  ["typescript", typescript],
])("the %s wrapper returns the old answer before the cutover and sends the pair", async (_, answer) => {
  posted.length = 0;
  expect(await answer("2027-01-13")).toBe("old says");
  await vi.waitFor(() => expect(posted.map(({ path }) => path)).toEqual(["/v1/chat/completions", "/shadow"]));
  expect(posted[1]).toMatchObject({ key: "Bearer heir-key", body: { heir: "banking77", pairs: [{ input: "hi", old: "old says", heir: "heir says" }] } });
});

test.each([
  ["python", python],
  ["typescript", typescript],
])("the %s wrapper returns the heir's answer from the cutover", async (_, answer) => {
  posted.length = 0;
  expect(await answer("2027-01-14")).toBe("heir says");
  expect(posted.map(({ path }) => path)).toEqual(["/v1/chat/completions"]);
});
