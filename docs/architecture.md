# Architecture

One TypeScript codebase holds the site, the durable workflows and the CLI. They share the schemas in `lib/schemas/`, so a record written by a workflow is the same type the page renders and the CLI prints.

```mermaid
flowchart LR
  Pages[Provider schedule pages] --> Registrar
  Repo[Your repo] --> Sandbox[Vercel Sandbox: clone and read] --> Surveyor
  Surveyor --> Registrar[Registrar: status per ID]
  Registrar --> Collector[Collector: replay cases]
  Collector --> Runner[Runner: old model and successor]
  Runner --> Examiner[Examiner: code checks, then a judge]
  Examiner -->|changed or broken| Drafter[Drafter: prompt edits]
  Drafter --> Runner
  Examiner -->|you press the button| Clerk[Clerk: pull request]
  Registrar -->|fine-tune, no successor| Testator[Testator: held-out answers]
  Testator --> Tutor[Tutor: training file, Adaption]
  Tutor --> Steward[Steward: serve and compare]
  Steward -->|you press the button| Clerk
```

## Where things run

| Part | Where | Why |
| --- | --- | --- |
| Pages and routes | Next.js on Vercel | One deploy for the site and its API |
| Migrations, heirs, schedule reads | Vercel Workflows, `workflows/` | A finished step is saved, and a run that waits for a trainer sleeps between checks |
| Repo checkouts | Vercel Sandbox, `lib/scan/checkout.ts` | A microVM that can reach GitHub and nothing else |
| Records | Neon Postgres, `lib/store/` | Runs, events, snapshots, heirs |
| Files | Vercel Blob, private | Schedule pages, testaments, training files, checkpoints |
| The heir | llama.cpp on a small Linux host, `heir-host/` | Adaption trains the model but doesn't serve it |

## A migration, step by step

1. `lib/pipeline/scan.ts` clones the repo, runs `git grep` for model IDs and reads the files that have one. `lib/scan/callsites.ts` finds the calls with ast-grep.
2. `lib/schedule/` holds one parser per provider page. `classify.ts` turns a row and today's date into a status.
3. `lib/replay/cases.ts` builds cases from call sites. The Collector returns a template and code checks its literals against the file before using it.
4. `lib/replay/run.ts` calls both models through thin `fetch` clients in `lib/providers/`. The raw response is needed: the status, the model that answered, the request ID and the error body.
5. `lib/replay/checks.ts` decides what code can decide. `lib/replay/judge.ts` asks a model from another provider about the rest, in both orders.
6. `lib/migrate/loop.ts` applies parameter removals and prompt edits to a copy of the files, runs the affected cases again, and keeps an edit only when more cases hold with it.
7. `lib/github/migration-pr.ts` writes the pull request. It re-reads the files at the head of the default branch and applies the patch there.

## An heir, step by step

1. `lib/heir/chatfile.ts` parses the training file and splits off the held-out rows with a seeded hash.
2. `lib/heir/testament.ts` records the old model's answer to each one.
3. `lib/heir/trainfile.ts` drops duplicates, empty answers and rows close to a held-out row.
4. `lib/heir/trainer/adaption.ts` uploads the file and starts an AutoScientist run. The workflow sleeps 30 seconds between polls.
5. The checkpoint goes to Blob. The heir host downloads it with a signed address, converts the adapter to GGUF and restarts one service. The trained adapter can be downloaded by the person who owns the heir.
6. `lib/pipeline/heir.ts` asks the heir every held-out row and stores each comparison.

## The trace

Every tool call, routing decision, typed record, memory read or write and refusal goes through `lib/trace/record.ts`. It redacts inputs, hashes outputs and saves the event. The five tabs on a run page and the five pages behind them are queries over those events.

## What a later run remembers

- Schedule snapshots, so a moved date shows up as a change.
- Replay cases and the old model's answers, per repo. A call site whose code hasn't changed keeps its cases.
- Parameters a model has rejected, with the provider's error. A case that uses one runs without it, or with the name the error suggests.

## Trust

Legatee trusts each provider's schedule page and response fields. It takes the old model's recorded answers as how the old model behaved, which is a different thing from being right. A held-out match rate says how close the heir is to the old model on those rows.
