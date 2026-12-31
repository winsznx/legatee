Legatee finds every model your code calls that is about to be shut down, proves a successor on your own prompts, and trains an heir for the fine-tune that has none.

On 31 Dec 2026 the old model answered 300 held-out rows for the last recorded time. The heir, trained on Adaption on 1,200 rows, matched it on 243 of them. The 57 misses are [listed here](https://legatee-app.vercel.app/heir/banking77#misses). `gpt-6-luna`, the replacement OpenAI lists, matched it on 259 when given the same prompt. This case is a stand-in: the old model is `gpt-4.1-mini` with a fixed task prompt on the public Banking77 dataset, not a customer's fine-tune. A prompt can be handed to a new model, which is why the replacement does well here. What a real fine-tune learned in training can't be.

[![ci](https://github.com/winsznx/legatee/actions/workflows/ci.yml/badge.svg)](https://github.com/winsznx/legatee/actions/workflows/ci.yml)

## Try it in 60 seconds, no sign-up

Live: **https://legatee-app.vercel.app**. Film, 2 minutes: **https://youtu.be/rGPuh-YLfms**

1. Open the site. The heir's result is on the first screen.
2. Press "Open the heir case", tap a sample, press "Ask both". The old model's answer appears beside the heir's, usually within 30 seconds. Scroll to the misses.
3. Open [the ask.py case](https://legatee-app.vercel.app/cases/ask-py), read the inventory and the evidence table, and press "Re-run five cases live".
4. Paste any public repo into [Scan a repo](https://legatee-app.vercel.app/scan).
5. Press "Open this run's trace" and go through the five tabs.

## What it is

OpenAI shuts down `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` and `gpt-4.1-mini` on January 14, 2027, and every fine-tune built on them goes too. Fine-tuning closed on December 15, 2026, so those models can't be retrained.

Legatee is for engineers whose code names a model that's about to stop answering. For a plain model ID, it replays your own prompts on the old model and the successor and opens a pull request with the evidence. For a fine-tune, it records what the old model says while it still answers, trains a small open model on those answers, and counts how often the two agree on rows the new one never saw.

## Where to check each claim

| Criterion | What proves it |
| --- | --- |
| Technical architecture | [`workflows/`](workflows) has the durable runs. [`lib/replay/checks.ts`](lib/replay/checks.ts) decides cases in code before any model is asked. [`lib/schemas/`](lib/schemas) types every outside payload. [CI](.github/workflows/ci.yml) runs typecheck, tests and build |
| Innovation | [The heir](https://legatee-app.vercel.app/heir/banking77), compared on rows recorded before the shutdown. Reroutes read from the answering model's own field, in [`lib/replay/reroute.ts`](lib/replay/reroute.ts). Old answers saved in your repo, in [`lib/github/migration-pr.ts`](lib/github/migration-pr.ts) |
| Real-world use | [Three public repos](https://legatee-app.vercel.app/cases) migrated on forks, with real pull requests. [The schedule](https://legatee-app.vercel.app/schedule) of three providers, read again every day |
| Execution | The live site, and [`tests/e2e/judge-path.spec.ts`](tests/e2e/judge-path.spec.ts), which walks the five steps above at 375 px and 1280 px |

| Trait | Page | Source |
| --- | --- | --- |
| Routing | [/routing](https://legatee-app.vercel.app/routing) | [`lib/agents/router.ts`](lib/agents/router.ts) |
| Structured outputs | [/records](https://legatee-app.vercel.app/records) | [`lib/schemas/`](lib/schemas) |
| Memory and state | [/memory](https://legatee-app.vercel.app/memory) | [`lib/store/queries.ts`](lib/store/queries.ts) |
| Tool execution | [/tools](https://legatee-app.vercel.app/tools) | [`lib/trace/record.ts`](lib/trace/record.ts) |
| Guardrails | [/guardrails](https://legatee-app.vercel.app/guardrails) | [`lib/guard/`](lib/guard) |

Every run has the same five as tabs, and `/runs/<id>.json` returns all of it.

## Run it

You need Node 22.19 or later and pnpm 10.

```bash
git clone https://github.com/winsznx/legatee && cd legatee
pnpm install
pnpm test
pnpm dev                # http://localhost:3000

git clone --depth 1 https://github.com/pengfeng/ask.py ../ask.py
pnpm legatee scan ../ask.py    # no key needed
```

That scan ends with `7 model IDs. 3 dying, first on Jan 14, 2027 (gpt-4o-mini in ask.py:156).` It exits with 1 when something is dying, so it can fail a CI job, and pnpm prints `Command failed` under it.

With no configuration, `pnpm dev` shows saved copies of real runs from [`data/saved/`](data/saved), each labelled `Replayed run` with its original time. Copy `.env.example` to `.env` to turn on the rest:

| Name | What it turns on |
| --- | --- |
| `DATABASE_URL` | Live runs. Any Postgres. Run `pnpm db:migrate` once |
| `BLOB_READ_WRITE_TOKEN` | Stored schedule pages, testaments and checkpoints |
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | The agents, and replays for those providers |
| `ANTHROPIC_API_KEY` | Replays of Claude calls |
| `ADAPTION_API_KEY` | Training an heir |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET` | Sign-in and pull requests |
| `SESSION_SECRET`, `KEY_ENCRYPTION_SECRET` | Sessions, and encrypting pasted keys |
| `HEIR_HOST_URL`, `HEIR_HOST_TOKEN` | Your own heir host. [`heir-host/setup.md`](heir-host/setup.md) has every command |
| `LEGATEE_RUN_CAP_USD`, `LEGATEE_DAILY_CAP_USD` | Spend caps |

Scans on the site clone inside Vercel Sandbox, so they need a linked Vercel project. The CLI doesn't.

The CLI has two more commands. `record` saves an old model's answers and `compare` counts how many of them any OpenAI-shaped endpoint reproduces. [The CLI docs](https://legatee-app.vercel.app/docs/cli) have both.

The browser test needs Chromium once, then runs against the live site:

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

## How it works

```mermaid
flowchart LR
  Pages[Provider schedule pages] --> Registrar
  Repo[Your repo] --> Surveyor[Surveyor: IDs and call sites]
  Surveyor --> Registrar[Registrar: status per ID]
  Registrar --> Collector[Collector: replay cases]
  Collector --> Runner[Runner: old model and successor]
  Runner --> Examiner[Examiner: code checks, then a judge]
  Examiner -->|changed or broken| Drafter[Drafter: prompt edits]
  Drafter --> Runner
  Examiner -->|you press the button| Clerk[Clerk: pull request]
  Registrar -->|fine-tune, no successor| Testator[Testator: old answers]
  Testator --> Tutor[Tutor: training]
  Tutor --> Steward[Steward: serve and compare]
  Steward -->|you press the button| Clerk
```

The router is code. It picks who handles a step from the step's type and the provider, and writes down the rule it used.

| Agent | Handled by |
| --- | --- |
| Registrar, Surveyor, Runner, Testator, Tutor, Steward, Clerk | Code, no model |
| Collector | `gpt-6-luna`. Every literal part of a prompt it returns must be found in the call site's file |
| Examiner | Seven code checks, then `gemini-3.5-flash-lite` for OpenAI pairs or `gpt-6-luna` for Google and Anthropic pairs. A judge never shares a provider with the pair |
| Drafter | `gpt-6.2-sol`, only for cases that changed or broke |

**Statuses.** `Retired`, `Rerouted`, `Dying` with its date, `Fine`, `No successor` and `Unknown ID`. Each comes from the provider's own page, parsed by [`lib/schedule/`](lib/schedule), and each page is stored with its hash. When a page changes shape, the parser stops and the last good copy is used.

**Checks.** answered, format, tool call, keys, label, refusal and length, in [`lib/replay/checks.ts`](lib/replay/checks.ts). A judge is asked only when all of them pass and the texts still differ. It sees the pair twice, once in each order, and two different answers make the case `Disputed`.

**The migration loop.** [`lib/migrate/loop.ts`](lib/migrate/loop.ts) swaps the ID, drops parameters the successor rejects with the provider's error as the reason, and tries prompt edits. A parameter whose error names a replacement is renamed. Cases a parameter broke run again without it. An edit stays only if more cases hold with it. It stops after 4 rounds, 20 files, 400 lines or the spend cap.

**The heir.** [`workflows/heir.ts`](workflows/heir.ts) records the old model's answers to the held-out rows, removes training rows that are close to one of them, trains on Adaption AutoScientist, loads the adapter into llama.cpp on a small host and asks it every held-out row. The pull request adds a wrapper in [Python](lib/heir/shadow/legatee_shadow.py) or [TypeScript](lib/heir/shadow/legatee-shadow.ts) that keeps the old model answering until the cutover date. For an uploaded file, [`lib/heir/chatfile.ts`](lib/heir/chatfile.ts) picks the held-out rows with a seeded hash. The stand-in's rows were picked the same way, before training, by [`scripts/banking77.py`](scripts/banking77.py).

The runs are Vercel Workflows: each finished step is saved, and a run that's waiting for the trainer sleeps between checks. [`docs/architecture.md`](docs/architecture.md) has the full description.

## Evidence

[`data/evidence.json`](data/evidence.json) holds every number here. [`scripts/build-evidence.ts`](scripts/build-evidence.ts) builds the cases, the heir and the agent timings from the saved runs.

### The heir

`Stand-in`. [Banking77](https://huggingface.co/datasets/PolyAI/banking77) sorts a customer's message into one of 77 intents.

| | |
| --- | --- |
| Old model | `gpt-4.1-mini-2025-04-14`, 300 held-out answers recorded 31 Dec 2026 |
| Training file | 1,200 rows, all answered by the old model. 68 rows near a held-out one were removed before that |
| Trainer | Adaption AutoScientist on `Qwen/Qwen3.5-2B`, 1 iteration, 16 min 15 s |
| Adaption's own win rate | 0.64 |
| Matched the old model | 243 of 300. 26 of the 57 misses aren't valid intents, such as `top_up` |
| Against the dataset's labels | Old model 237 of 300, heir 214 of 300 |
| The listed replacement | `gpt-6-luna` with the same prompt matched the old model on 259 of 300 and the labels on 248 |
| The old model against itself | 297 of 300 on a second pass |
| Speed on the heir host | Half the rows answered within 12.4 s, 95 percent within 28.3 s, on 2 shared CPU cores with 1.3 GB of memory |

### Three public repos

Nobody's upstream repo was touched. The pull requests are on forks.

| Repo | Move | Cases | Compared with | Result | Pull request |
| --- | --- | --- | --- | --- | --- |
| [pengfeng/ask.py](https://github.com/pengfeng/ask.py) at `2d533fd` | `gpt-4o-mini` to `gpt-6-luna` | 24, all generated | Old answers saved by an earlier run | [19 hold, 4 changed, 1 disputed](https://legatee-app.vercel.app/runs/ee3f265607) | [#1](https://github.com/winsznx/ask.py/pull/1), from an earlier run, closed |
| [dbos-inc/research-agent-prototype](https://github.com/dbos-inc/research-agent-prototype) at `6b80659` | `gemini-2.5-flash` to `gemini-3.5-flash-lite` | 12, all generated, without the search tool | None. The old model is gone | [10 hold, 2 broken](https://legatee-app.vercel.app/runs/7c255b4fc2) | [#2](https://github.com/winsznx/research-agent-prototype/pull/2) |
| [smcady/Cairn](https://github.com/smcady/Cairn) at `10ced72` | `claude-sonnet-4-5-20250929` to `claude-sonnet-5-6` | 61, 4 from the repo | None. No Anthropic key | [Not run](https://legatee-app.vercel.app/runs/10ead616f1) | [#2](https://github.com/winsznx/Cairn/pull/2) |

The full connect flow has run once on the live site, on 31 Dec 2026, from GitHub sign-in to [ask.py #2](https://github.com/winsznx/ask.py/pull/2), opened by the button. In [that run](https://legatee-app.vercel.app/runs/d5bd53435f) 7 of 25 cases hold and 18 weren't run, because the judge couldn't answer in both orders.

With no old answers, `Holds` means only that the successor answered and the answer parses. In the last ask.py run the prompt edits didn't help, so none were kept. [The run before it](https://legatee-app.vercel.app/runs/014d1d1917) kept two and went from 19 holding to 20.

A case that doesn't hold is written out in full on its page and in its pull request.

### Seen live

- Asked for `gemini-3.7-flash`, answered by `gemini-3.8-flash`, 31 Dec 2026 09:54 UTC, request `YCY2a-ZNi8PF0g_g55LgBg`. It's in [this run](https://legatee-app.vercel.app/runs/862df5d431).
- `gpt-6-luna` refuses `temperature` when it's set to anything but 1. The daily read learned that from a test call and stored the 400, so a migration that meets the parameter leaves it out. It's on [/memory](https://legatee-app.vercel.app/memory).

### Agent models

Every answer is parsed against a schema. These are all the calls in the saved runs:

| Agent and model | Calls | Fit the schema | Median | 95th percentile |
| --- | --- | --- | --- | --- |
| Drafter on gpt-6.2-sol | 18 | 18 | 3.3 s | 5.9 s |
| Examiner on gemini-3.5-flash-lite | 112 | 102 | 13.6 s | 36.9 s |
| Examiner on gemini-3.6-flash | 10 | 1 | 46.3 s | 46.3 s |
| Collector on gpt-6-luna | 5 | 5 | 26.4 s | 30.4 s |

The judge's times include waiting for its turn on a free Gemini key. Of the 19 judge calls that didn't fit, 18 were refused for quota and 1 timed out. All but one were in [the connect flow run](https://legatee-app.vercel.app/runs/d5bd53435f). `gemini-3.6-flash` takes over when the first judge is refused.

## Guardrails

Each one has a test that triggers it.

| Rule | Enforced in | Test |
| --- | --- | --- |
| Pull requests only, on `legatee/` branches | [`lib/github/pr.ts`](lib/github/pr.ts) | [`pull-request.test.ts`](tests/guard/pull-request.test.ts) |
| No pull request on a repo that hasn't installed the App | [`lib/github/pr.ts`](lib/github/pr.ts) | [`pull-request.test.ts`](tests/guard/pull-request.test.ts) |
| Nothing from a scanned repo is run | [`lib/scan/checkout.ts`](lib/scan/checkout.ts) | [`checkout.test.ts`](tests/scan/checkout.test.ts) |
| Secret files skipped, key-shaped text cut | [`lib/scan/secrets.ts`](lib/scan/secrets.ts), [`lib/guard/redact.ts`](lib/guard/redact.ts) | [`guard.test.ts`](tests/guard/guard.test.ts) |
| No edit outside the inventory, 20 files and 400 lines at most | [`lib/migrate/patch.ts`](lib/migrate/patch.ts) | [`loop.test.ts`](tests/migrate/loop.test.ts) |
| Spend capped per run and per day | [`lib/guard/spend.ts`](lib/guard/spend.ts) | [`guard.test.ts`](tests/guard/guard.test.ts) |
| Runs on connected repos stay off the public pages | [`lib/store/queries.ts`](lib/store/queries.ts) | [`private.test.ts`](tests/store/private.test.ts), in CI against Postgres |
| One wait on a 429, then stop | [`lib/replay/run.ts`](lib/replay/run.ts) | [`replay.test.ts`](tests/checks/replay.test.ts) |
| One retry when an answer doesn't fit its schema | [`lib/agents/model.ts`](lib/agents/model.ts) | [`agents.test.ts`](tests/guard/agents.test.ts) |
| Files over 1 MB skipped and listed | [`lib/scan/inspect.ts`](lib/scan/inspect.ts) | [`guard.test.ts`](tests/guard/guard.test.ts) |
| Hourly limits for visitors | [`lib/guard/limits.ts`](lib/guard/limits.ts) | [`guard.test.ts`](tests/guard/guard.test.ts) |
| A claim with no live call behind it says so | [`lib/replay/search.ts`](lib/replay/search.ts) | [`search.test.ts`](tests/checks/search.test.ts) |

## Built during the event

The first commit is dated 30 Dec 2026, Lagos time. Nothing here existed before the event. I built it alone with an AI coding agent.

## Credits

| What | Used for |
| --- | --- |
| Next.js, React, Tailwind CSS | The site |
| Workflow SDK, Vercel Functions, Sandbox, Blob and Schedules | Durable runs, checkouts, files and the daily read |
| Neon Postgres, Drizzle, node-postgres | Records |
| AI SDK | The agents' model calls |
| zod | Parsing every outside payload |
| ast-grep, jsdiff | Finding calls and writing diffs |
| Octokit, jose | GitHub and sessions |
| Vitest, Playwright, tsx, TypeScript | Tests and tooling |
| llama.cpp (MIT) | Serving the heir and converting its adapter |
| Qwen3.5-2B (Apache 2.0), GGUF by Unsloth | The heir's base model |
| Adaption AutoScientist | Training the heir |
| OpenAI and Google Gemini APIs | The models under test, the agents and the judges |
| OpenAI, Anthropic and Google deprecation pages | The schedule |
| Banking77 by PolyAI (CC-BY-4.0) | The stand-in case |
| [pengfeng/ask.py](https://github.com/pengfeng/ask.py), [dbos-inc/research-agent-prototype](https://github.com/dbos-inc/research-agent-prototype), [smcady/Cairn](https://github.com/smcady/Cairn) (all MIT) | The three cases |
| Libre Caslon Text, Courier Prime (OFL) | Type |
| Cartesia | The film's narration, an AI voice |

## Limits

**The heir**
- The heir case is a stand-in. `gpt-4.1-mini` with a fixed prompt plays the part of a fine-tune, because I don't have one.
- On this stand-in the listed replacement beats the heir. Try that first if your model's behaviour is all in its prompt. The case for an heir is a fine-tune whose behaviour isn't, and I haven't been able to show one.
- A match rate says how close the heir is to the old model on those rows. It doesn't say the heir is right.
- Adaption's win rate is Adaption's own measure.
- An 81 percent match isn't enough to switch over blind. That's what the misses and shadow mode are for.
- It runs on one small shared machine, takes 12 seconds for half its answers and has no second machine behind it. After the cutover date the wrapper has no fallback. That host serves one base model, so `Qwen/Qwen3.5-2B` is the only one you can pick on the site.
- Adaption is the only trainer, and it needs at least 1,000 rows.
- No heir pull request has been opened yet, so shadow mode has only been run in tests.
- The heir's pull request adds the wrapper. It doesn't edit your call sites.
- The wrapper sends sampled requests to Legatee: the messages, the old answer and the heir's answer. Set the rate to 0 to send nothing.

**Migrations**
- Call sites are read in Python, TypeScript and JavaScript. Other languages get the ID inventory only.
- Prompts built at runtime from data outside the repo can't be replayed. They're listed under "What wasn't checked".
- Most cases are `Generated`, because these repos keep few real inputs. They're Legatee's guesses at real inputs.
- There was no Anthropic key, so Cairn's move is listed and wasn't tested. Its page says so, and the agents run on OpenAI and Google models.
- The research-agent call uses Google Search. The key used here can't, so its cases ran without it.
- `gemini-2.5-flash` no longer answers new projects, so that repo has no old answers to compare with.
- One case more or less holding between two runs is noise. The models don't answer the same way twice.
- The judge for OpenAI pairs runs on a free Gemini key with a per-minute limit. When several people press "Re-run five cases live" at once, some cases come back `Not run`, and the page says the judge couldn't answer.
- The three case pull requests were opened from my machine by a script that calls [`lib/github/migration-pr.ts`](lib/github/migration-pr.ts), the code the button calls.
- A judge is a model and can be wrong. Asking it in both orders catches some of that.

**Keys and access**
- On a connected repo the replays run on your key. The agents that read the repo, judge answers and draft edits run on Legatee's OpenAI and Gemini keys. The Gemini key is on the free tier, where Google may use what it's sent to improve its products. Don't connect a repo whose prompts are confidential.
- A model with no known price counts at the dearest listed rate.
- The GitHub webhook checks its signature and does nothing else.

**The schedule**
- Three providers are covered: OpenAI, Anthropic and Google.
- A status is as fresh as the last read, once a day or when someone scans. Google's dates are the earliest possible ones.
- Google's page no longer lists Gemini 1.5, so those IDs show as `Unknown ID`.
- OpenAI says dedicated capacity after a shutdown may be available through its sales team. Legatee doesn't cover that.
