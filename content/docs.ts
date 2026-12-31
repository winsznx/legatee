export interface DocPage {
  title: string;
  summary: string;
  body: string;
}

export const docPages = {
  quickstart: {
    title: "Quickstart",
    summary: "Scan a repo on the site or from a clone, with no key and no account.",
    body: `Paste a public GitHub link into [Scan a repo](/scan). Legatee clones it, finds every model ID in its text files, and checks each one against the schedule pages OpenAI, Anthropic and Google publish. It runs nothing in the repo and makes no model calls.

To scan a folder on your own machine, clone Legatee and point it at the folder:

\`\`\`bash
git clone https://github.com/winsznx/legatee
cd legatee
pnpm install
pnpm legatee scan ../your-repo
\`\`\`

You need Node 22.19 or later and pnpm. The last line of the output names the ID that dies first. An example:

\`\`\`text
14 model IDs. 5 dying, first on Jan 14, 2027 (gpt-4.1-mini in src/classify.ts:41).
\`\`\`

## Fix what it finds

1. Open [Connect](/connect), sign in with GitHub and install Legatee on the repo.
2. Pick an ID marked Dying, Rerouted or Retired and press Migrate.
3. Paste a key for that provider. It's encrypted, used for this run and deleted when the run ends.
4. Read the cases. Press Open pull request if you agree with them.

A fine-tuned model shows No successor and a button to train an heir. See [The heir](/docs/heir).`,
  },
  statuses: {
    title: "How statuses are decided",
    summary: "The six statuses, the page each one comes from, and the order they're checked in.",
    body: `Read a status as what the provider's own schedule page says about an ID on the day of the last fetch. Code decides it. No model is asked.

| Status | What it means |
| --- | --- |
| Retired | The shutdown date has passed, or the provider lists the model as retired |
| Rerouted | The provider says calls that name this ID go to another model |
| Dying, with a date | A shutdown date is published and it's in the future |
| No successor | A fine-tuned ID whose base model is dying or retired |
| Fine | Listed, with no shutdown date |
| Unknown ID | On no provider's page |

Rerouted is checked before Retired, because a rerouted ID can still answer. The answer comes from a different model than the one your code names.

## Where the dates come from

- OpenAI: \`https://developers.openai.com/api/docs/deprecations.md\`, plus its model catalog for IDs with no shutdown date
- Anthropic: \`https://platform.claude.com/docs/en/about-claude/model-deprecations.md\`
- Google: \`https://ai.google.dev/gemini-api/docs/deprecations.md.txt\`

Every fetch is stored with its time and sha256. [The schedule](/schedule) shows the current rows and what changed since the fetch before. If a page can't be read, Legatee uses the last good snapshot and says when it was taken.

## Listed or seen

A reroute that only the page mentions says "Listed as rerouted". When a live call named one model and the response named another, the row says "Asked X, answered by Y" with the time and the request ID.`,
  },
  "replay-set": {
    title: "How the replay set is built",
    summary: "How call sites become test cases, and how generated inputs are labelled.",
    body: `Open any [case](/cases) to see its replay set. Each entry is one call your code makes, with the prompt, tools, response format and parameters it uses, pointed at the file and line it came from.

1. ast-grep finds the call sites in Python, TypeScript and JavaScript files that name the old model.
2. The Collector, a model, reads the function around the call and returns the prompt as a template with named variables. Code then checks that every literal part of that prompt is really in the file. If it isn't, the site gets no case.
3. Inputs come from the repo first: fixtures, example files, and strings its tests pass in.
4. The set is filled to 12 cases per call site with inputs the Collector writes. Those carry the label \`Generated\` here, in the JSON and in the pull request.

Each case is hashed. A later run on the same repo reuses the cases of every call site whose code hasn't changed, and says so in its Memory tab.

## What gets no case

A call site whose prompt is built from data outside the repo, such as a database row, can't be replayed. It's listed under "What wasn't checked" with its file and line.`,
  },
  checks: {
    title: "Checks and the judge",
    summary: "The seven code checks, when a judge model is asked, and what each verdict means.",
    body: `Read a verdict from left to right: which check decided it, then the old answer beside the new one. Code runs first, and a model is asked only when code can't settle it.

| Check | Fails when |
| --- | --- |
| answered | The successor's call returned an error |
| format | The answer doesn't parse as the JSON or tool call the code asked for |
| tool call | Another tool was called, or its arguments have other keys or types |
| keys | The JSON has other keys or types, or an enumerated field has another value |
| label | A label-shaped answer isn't the same label |
| refusal | One model refused and the other didn't |
| length | The answer is under 0.4 or over 2.5 times the length of the old one |

A case runs the checks that fit its shape, so a plain text answer has no tool check.

## The judge

If every check passes and the two texts still differ, a judge compares their meaning. It comes from a different provider than the pair under test. It sees the two answers twice, once in each order.

## Verdicts

- \`Holds\`: every check passed, and the texts match or the judge said they mean the same in both orders.
- \`Changed\`: a later check failed, or the judge said the meaning differs in both orders.
- \`Broken\`: the call failed or the answer doesn't parse.
- \`Disputed\`: the judge gave a different opinion in each order.
- \`Not run\`: the run stopped before this case, with the reason beside it.

## Baselines

\`Paired\` means the old model answered in the same run. \`Recorded\` means its answers were saved earlier, with their date. \`No baseline\` means the old model is gone and nothing was saved, so only answered and format can be checked.`,
  },
  migration: {
    title: "The migration loop",
    summary: "What a migration changes, what it refuses to change, and when it stops.",
    body: `Start a migration from a connected repo: press Migrate beside an ID, check the successor it suggests, and set a spend cap. The suggestion is the replacement the provider lists.

1. Every case runs on the old model and on the successor.
2. Code swaps the ID in every file of the inventory that names it.
3. If the successor rejected a parameter, code removes that parameter from the call, or renames it when the error names a replacement, and quotes the provider's error as the reason. The cases it broke run again. The rule is remembered, so later runs drop the parameter before their first call.
4. For cases that are Changed or Broken, the Drafter, a model, proposes prompt edits, each tied to the case IDs it's meant to fix.
5. The affected cases run again on the edited code.

Steps 3 to 5 repeat until nothing is Changed or Broken, or until a limit is reached.

| Limit | Default |
| --- | --- |
| Iterations | 4 |
| Files changed | 20 |
| Lines changed | 400 |
| Spend per run | The cap you set |

The daily cap on Legatee's own keys also applies. The agents that read the repo, judge answers and draft edits run on those keys. The replays run on yours.

An edit to a file outside the inventory is refused and recorded on [Guardrails](/guardrails). Cases that still don't hold at the end are written into the pull request in full, with both answers.`,
  },
  heir: {
    title: "The heir",
    summary: "Record a fine-tune while it still answers, train a model on your rows, and compare the two.",
    body: `Start with the old model's answers, because they can't be recorded after the shutdown. From a connected repo press Train an heir beside the fine-tuned ID, or record them on your own machine with [the CLI](/docs/cli) so your key never leaves it.

## The testament

Held-out rows are set aside before anything is trained. Supply your own, or Legatee takes 10 percent of the training rows, 500 at most, picked by a seeded hash so the same file always gives the same rows. The old model answers each one. Every answer is stored with its request ID, time and sha256.

## The training file

Upload OpenAI chat JSONL, the same file you fine-tuned on. Legatee drops duplicates, empty answers and rows that nearly repeat a held-out row, and shows how many of each. Adaption needs 1,000 rows. If you have fewer, record the old model on more of your own inputs, or let Adaption add rows. Added rows are counted apart.

## The trainer

Adaption's AutoScientist fine-tunes an open base model on the file. Its win rate is Adaption's own score. The count that matters here is the comparison below.

## Serving

The trained adapter is served by llama.cpp behind an OpenAI-shaped endpoint. You change a base URL, a model name and a key:

\`\`\`bash
curl https://legatee-app.vercel.app/heir/<slug>/v1/chat/completions \\
  -H "authorization: Bearer $LEGATEE_HEIR_KEY" \\
  -H "content-type: application/json" \\
  -d '{"messages":[{"role":"user","content":"My card was declined"}]}'
\`\`\`

The key is shown once, when the heir is created. Streaming isn't supported.

## The comparison

Every held-out row goes to the heir, and its answer is compared with the old model's. The page shows the count and every miss.

## Shadow mode

The heir's pull request adds a small wrapper in Python or TypeScript. Until the cutover date it returns the old model's answer and sends a sample of the same calls to the heir in the background. From that date it returns the heir's answer. For each sampled call the heir gets the messages, and Legatee stores the last one with both answers. Set \`sampleRate\` to 0 in \`.legatee/legatee.json\` to send nothing before the cutover.`,
  },
  "pull-request": {
    title: "The pull request",
    summary: "What the pull request contains, file by file, and who opens it.",
    body: `Press Open pull request on a finished run. Nothing is pushed before that. Legatee creates a branch and never writes to the default branch, merges or force pushes.

The description goes in this order:

1. What is dying and when, with a link to the provider's page.
2. What changed: IDs, parameters and prompts, each with its reason.
3. The evidence table, one row per case, and both answers in full for every case that didn't hold.
4. What wasn't checked.
5. Where the baseline is saved.
6. A link to the run's trace.

## The files it adds

| File | What it holds |
| --- | --- |
| \`.legatee/baseline/<model>/<case>.json\` | One request and the old model's answer to it |
| \`.legatee/report.md\` | The description, kept in the repo |
| \`.legatee/legatee.json\` | The model pair, the shutdown date and the case hashes |

An heir's pull request adds the testament, the shadow wrapper and the config that points at the heir. It doesn't wire the wrapper into your code. That edit is yours.

If a Legatee pull request for the same change is already open, you get its number instead of a second one.`,
  },
  guardrails: {
    title: "Guardrails",
    summary: "What Legatee refuses to do, and the limits it runs under.",
    body: `Open [Guardrails](/guardrails) to see each rule with the events that triggered it.

- Pull requests only. No push to a default branch, no merge, no force push.
- A pull request on a connected repo needs push access to it.
- Forks for repos you don't own. Nothing is posted on an upstream repo.
- Nothing from a scanned repo is installed, imported or run. The clone happens in a sandbox whose network reaches GitHub and nothing else.
- Secret files, such as \`.env\` and private keys, are skipped by name. Strings shaped like keys are redacted before any text is stored or sent to a model.
- Models that read a repo have no write tools. Code applies their edits and refuses any file outside the inventory.
- Every model output is parsed against a schema. A bad one is retried once with the error, then the step is blocked.
- A 429 is waited out once for the time the provider states. After a second one the run stops. An overloaded provider gets one more try, and then the case reads Not run.
- Spend is capped per run and per day, and checked before each call.
- Repos over 200 MB and files over 1 MB are skipped and listed.

## Visitor limits

Per visitor, per hour: 10 scans, 20 live re-runs and 10 uses of Ask both. Signed in, per hour: 10 migrations and 2 heirs.`,
  },
  cli: {
    title: "The CLI",
    summary: "Three commands, run from a clone: scan, record and compare.",
    body: `Run every command from a clone of [the repo](https://github.com/winsznx/legatee) after \`pnpm install\`. Add \`--json\` for machine output.

## scan

\`\`\`bash
pnpm legatee scan ../your-repo
\`\`\`

Prints every model ID with its status, file, line and listed replacement. It needs no key. The folder can be a git repo or a plain folder.

## record

\`\`\`bash
export OPENAI_API_KEY=your-key
pnpm legatee record --model gpt-4.1-mini-2025-04-14 \\
  --in data/heir/banking77/heldout.jsonl --out testament.jsonl \\
  --system data/heir/banking77/system-prompt.txt --max-usd 0.20
\`\`\`

Sends each input to the old model and writes one line per answer. \`--in\` has one JSON object per line with an \`input\`, and a \`label\` if you know the right answer. \`--system\` is a file with the system message. Your key goes to OpenAI and nowhere else. If it stops, run it again and it continues from the rows it has.

## compare

\`\`\`bash
export LEGATEE_HEIR_KEY=your-heir-key
pnpm legatee compare --testament testament.jsonl \\
  --heir https://legatee-app.vercel.app/heir/<slug>/v1
\`\`\`

You get the key when you train an heir. The Banking77 stand-in's key isn't given out, so try that one with Ask both on [its page](/heir/banking77).

Asks any OpenAI-shaped endpoint every row of the testament and prints the count and every miss. \`--model\` sets the model name and \`--system\` adds a system message, if your endpoint needs them. Leave the key out for an endpoint that doesn't check one.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Clean. For compare, every row matched |
| 1 | Something is dying, rerouted or retired. For compare, there are misses |
| 2 | It couldn't check: no key, a refused call or a page that didn't load |
| 3 | Bad usage |

In CI, \`pnpm legatee scan <path>\` fails the job as soon as a model in the code gets a shutdown date.`,
  },
  "run-it-yourself": {
    title: "Run it yourself",
    summary: "The services and environment names the site needs, and the setup for a heir host.",
    body: `Start with a clone and no configuration. The site runs on saved copies of real runs, each labelled \`Replayed run\`:

\`\`\`bash
pnpm install
pnpm dev
\`\`\`

Copy \`.env.example\` to \`.env\` and fill in what you want to turn on:

| Name | What it turns on |
| --- | --- |
| \`DATABASE_URL\` | Live runs. Any Postgres works. Run \`pnpm db:migrate\` once |
| \`BLOB_READ_WRITE_TOKEN\` | Stored schedule pages, testaments and checkpoints |
| \`OPENAI_API_KEY\`, \`GEMINI_API_KEY\` | The agents, and replays for those providers |
| \`ANTHROPIC_API_KEY\` | Replays of Claude calls |
| \`ADAPTION_API_KEY\` | Training an heir |
| \`GITHUB_APP_ID\`, \`GITHUB_APP_PRIVATE_KEY\`, \`GITHUB_APP_CLIENT_ID\`, \`GITHUB_APP_CLIENT_SECRET\` | Sign-in and pull requests |
| \`GITHUB_WEBHOOK_SECRET\` | Checking the signature on GitHub's webhook calls. Nothing is started by one |
| \`SESSION_SECRET\`, \`KEY_ENCRYPTION_SECRET\` | Sessions, and encrypting pasted provider keys |
| \`HEIR_HOST_URL\`, \`HEIR_HOST_TOKEN\` | Your heir host |
| \`LEGATEE_RUN_CAP_USD\`, \`LEGATEE_DAILY_CAP_USD\` | Spend caps |

Scans on the site clone inside Vercel Sandbox, so they need a linked Vercel project. The CLI needs neither.

## A heir host

Any Linux machine with 2 CPU cores and 3 GB of free memory can serve a 2B model. \`heir-host/setup.md\` lists every command, and nothing in it touches a service that isn't named \`legatee-*\`. When the host answers, put its address and token in \`HEIR_HOST_URL\` and \`HEIR_HOST_TOKEN\`.`,
  },
  json: {
    title: "JSON output",
    summary: "The run file behind every page, and the JSON each command prints.",
    body: `Add \`.json\` to any run's address to get everything its page shows:

\`\`\`bash
curl https://legatee-app.vercel.app/runs/<id>.json
\`\`\`

| Key | What it holds |
| --- | --- |
| \`run\` | The subject, status, times, cost and result |
| \`label\` | \`Replayed run\` when the page shows a saved copy, otherwise null |
| \`routing\` | Which agent or model handled each step, and the rule that chose it |
| \`records\` | Typed records by name, such as \`ReplayCase\` and \`CaseResult\` |
| \`memory\` | What the run read from earlier runs and what it saved |
| \`tools\` | Every call with its input, output hash, duration and cost |
| \`guardrails\` | What was refused or stopped, and why |

The zod schemas behind these are in \`lib/schemas/\`. An heir and the schedule have the same kind of address:

\`\`\`bash
curl https://legatee-app.vercel.app/heir/banking77.json
curl https://legatee-app.vercel.app/schedule.json
\`\`\`

## From the CLI

| Command | What \`--json\` prints |
| --- | --- |
| \`scan\` | The inventory: \`findings\`, \`filesRead\`, \`skipped\` and the \`snapshots\` it trusted |
| \`record\` | \`model\`, \`recorded\`, \`total\`, \`costUsd\` and how it ended |
| \`compare\` | \`total\`, \`matched\` and \`misses\` |

## For language models

[/llms.txt](/llms.txt) lists these pages with a summary each. [/llms-full.txt](/llms-full.txt) has their full text.`,
  },
} satisfies Record<string, DocPage>;
