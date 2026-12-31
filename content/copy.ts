import { docPages } from "./docs";
import type { HeirEstimate } from "@/lib/schemas/heir";
import type { CheckName } from "@/lib/schemas/replay";
import type { BaselineKind, LabelKind, StatusKind, VerdictKind } from "@/lib/schemas/status";

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export const site = {
  name: "Legatee",
  url: "https://legatee-app.vercel.app",
  repo: "https://github.com/winsznx/legatee",
  source: "Source",
  skip: "Skip to the page",
  navLabel: "Main",
  theme: "Light or dark",
  copy: "Copy",
  copied: "Copied",
  noStore: "This copy of Legatee has no DATABASE_URL, so it only shows saved runs. Scan with pnpm legatee scan <path>, or use the live site.",
  showAll: (rows: number) => `Show all ${rows.toLocaleString("en-US")}`,
  description:
    "Legatee finds every model your code calls that is about to be shut down, proves a successor on your own prompts, and trains an heir for the fine-tune that has none.",
  nav: {
    heir: "Heir",
    cases: "Cases",
    scan: "Scan",
    schedule: "Schedule",
    docs: "Docs",
    connect: "Connect",
  },
} as const;

export const statusWords: Record<StatusKind, string> = {
  retired: "Retired",
  rerouted: "Rerouted",
  dying: "Dying",
  fine: "Fine",
  no_successor: "No successor",
  unknown: "Unknown ID",
};

export const dyingOn = (date: string) => `Dying ${date}`;

export const verdictWords: Record<VerdictKind, string> = {
  holds: "Holds",
  changed: "Changed",
  broken: "Broken",
  disputed: "Disputed",
  not_run: "Not run",
};

export const baselineWords: Record<BaselineKind, string> = {
  paired: "Paired",
  recorded: "Recorded",
  none: "No baseline",
};

export const labelWords: Record<LabelKind, string> = {
  stand_in: "Stand-in",
  generated: "Generated",
  recorded: "Recorded",
  replayed: "Replayed run",
};

const checkNames: Record<CheckName, string> = {
  answered: "answered",
  format: "format",
  tool: "tool call",
  keys: "JSON shape",
  label: "label",
  refusal: "refusal",
  length: "length",
};

export const home = {
  title: "Home",
  hero: {
    label: "For teams with a fine-tuned model",
    claim: "Your fine-tune dies on January 14. You can't retrain it.",
    line: "Legatee records what it knows while it still answers, trains an heir, and proves it on rows the heir never saw.",
    openHeir: "Open the heir case",
    scan: "Scan a repo",
    noSignUp: "No sign-up.",
    misses: (count: number) => `${plural(count, "miss", "misses")}, all listed`,
    oldModel: "Old model:",
    heir: "Heir:",
    recorded: (date: string) => `recorded ${date}`,
    trainedOn: "trained on Adaption",
  },
  testament: {
    label: "Before the date",
    claim: "Ask it everything while it still answers.",
    line: "Held-out rows go to the old model one last time. Its answers are saved in your repo.",
  },
  heir: {
    label: "The successor",
    claim: "A model you own, trained on your rows.",
    old: "Old",
    new: "Heir",
    all: "See every miss",
    line: (trainer: string) => `Trained on ${trainer}, served behind the same API shape, compared row by row.`,
  },
  inventory: {
    label: "The rest of the repo",
    claim: "Every model ID, with its date.",
    line: "Retired, rerouted, dying on a date, or fine. Read from each provider's live schedule.",
  },
  reroute: {
    label: "No error, different model",
    asked: "Asked for",
    answered: "Answered by",
    request: (id: string) => `request ${id}`,
    claim: "You asked for one model. Another one answered.",
    line: "Legatee reads the model field on the live response and tells you which model really answered.",
  },
  pullRequest: {
    label: "What you get",
    claim: "A pull request with the evidence in it.",
    line: "The new ID, the parameters the new model rejects, the prompts that had to change, and the old answers kept as your baseline.",
    scan: "Scan a repo",
    docs: "Read the docs",
  },
} as const;

export const scan = {
  title: "Scan a repo",
  placeholder: "https://github.com/owner/repo",
  submit: "Scan",
  scanning: "Scanning",
  inputLabel: "GitHub repo link",
  result: "Inventory",
  openTrace: "Open this run's trace",
  note: "Reads the repo. Runs nothing in it. Costs no model calls.",
  steps: {
    cloned: (repo: string, commit: string, read: number, skipped: number) =>
      `Cloned ${repo} at ${commit}. ${plural(read, "file")} read, ${skipped} skipped.`,
    found: (ids: number, files: number) => `Found ${plural(ids, "model ID")} in ${plural(files, "file")}.`,
    schedules: (fetchedAt: string) => `Read the OpenAI, Anthropic and Google schedules, fetched ${fetchedAt}.`,
    counts: (retired: number, rerouted: number, dying: number, fine: number) =>
      `${retired} retired. ${rerouted} rerouted. ${dying} dying. ${fine} fine.`,
  },
  firstToGo: (model: string, date: string, days: number) => `First to go: ${model} on ${date}. ${plural(days, "day")}.`,
  columns: {
    model: "Model ID",
    provider: "Provider",
    status: "Status",
    date: "Date",
    replacement: "Listed replacement",
    location: "File and line",
    call: "How it is called",
  },
  callKinds: {
    chat: "chat",
    responses: "responses",
    messages: "messages",
    generateContent: "generateContent",
    embedding: "embedding",
    other: "other",
  },
  reroutedListed: (target: string, since: string) => `Listed as rerouted to ${target} since ${since}.`,
  reroutedListedNow: (target: string) => `Listed as rerouted to ${target}.`,
  reroutedSeen: (asked: string, answered: string, at: string) => `Rerouted. Asked ${asked}, answered by ${answered} on ${at}.`,
  noSuccessor: (base: string, date: string) =>
    `No successor. Base ${base} shuts down ${date} and fine-tuning is closed.`,
  trainHeir: "Train an heir",
  connect: "Connect this repo",
  download: "Download inventory (JSON)",
  errors: {
    badUrl: "Paste a GitHub repo link, like https://github.com/owner/repo.",
    private: "That repo is private. Connect it to scan it.",
    none: (files: number) => `No model IDs found in ${plural(files, "file")}.`,
    tooLarge: "This repo is over 200 MB. Connect it and pick a folder.",
    busy: (running: number) => `${plural(running, "scan is", "scans are")} running. Yours is next.`,
    failed: "The scan stopped before it finished. Try it again.",
    offline: "The connection dropped. Try it again.",
    visitorLimit: (scans: number) => `You've run ${plural(scans, "scan")} this hour. Saved cases are still open.`,
    scheduleUnreachable: (provider: string, copyFrom: string) =>
      `Couldn't reach ${provider}'s schedule. Showing the copy from ${copyFrom}.`,
  },
} as const;

export const cases = {
  title: "Cases",
  intro: "Real public repos, scanned and migrated on forks. Nothing was sent to their owners.",
  pair: (from: string, to: string) => `${from} to ${to}`,
  replaySet: (total: number, fromRepo: number, generated: number) =>
    `${plural(total, "case")}. ${fromRepo} from the repo, ${generated} generated.`,
  verdicts: (counts: Record<VerdictKind, number>) =>
    [
      `${counts.holds} hold.`,
      `${counts.changed} changed.`,
      `${counts.broken} broken.`,
      ...(counts.disputed ? [`${counts.disputed} disputed.`] : []),
      ...(counts.not_run ? [`${counts.not_run} not run.`] : []),
    ].join(" "),
  sections: {
    inventory: "Inventory",
    replay: "Replay set",
    evidence: "Evidence",
    migration: "The migration",
    after: "After the migration",
    pull: "The pull request",
    live: "Try it again",
  },
  notYet: "This repo hasn't been migrated yet.",
  nothingRan: "No case was run.",
  scannedAt: (licence: string) => `${licence} licence. Scanned at`,
  pullLink: (repo: string, number: number) => `${repo} #${number}`,
  baselineFolder: "The old answers are kept in",
  filterLabel: "Filter by verdict",
  all: "All",
  noneInFilter: "No case has this verdict.",
  fromRepo: "Repo",
  callSite: "Call site",
  inputFrom: "Input from",
  checks: "Checks",
  request: "The request",
  oldAnswer: "Old answer",
  newAnswer: "New answer",
  noAnswer: "No answer.",
  tokens: (input: number, output: number) => `${input.toLocaleString("en-US")} in, ${output.toLocaleString("en-US")} out`,
  decidedBy: (check: CheckName | "judge" | null) =>
    check === null ? "" : check === "judge" ? "Decided by the judge." : `Decided by the ${checkNames[check]} check.`,
  checkNames,
  judge: (model: string, oldFirst: boolean, same: boolean, span: string) =>
    `${model}, reading the ${oldFirst ? "old" : "new"} answer first: ${same ? "same meaning" : "different meaning"}.${span ? ` "${span}"` : ""}`,
  rerunning: "Calling both models",
  now: "Now:",
  then: "Then:",
  saved: "Saved:",
  oldNow: "Old model, now",
  newNow: "New model, now",
  oldThen: "Old model, then",
  newThen: "New model, then",
  newSaved: "New model, saved",
  filters: { changed: "Changed", broken: "Broken", disputed: "Disputed" },
  migration: {
    ids: "IDs",
    parameters: "Parameters",
    prompts: "Prompt edits",
    moved: (sites: number) => `Changed in ${plural(sites, "place")}.`,
    noParameters: "No parameter had to go.",
    noPrompts: "No prompt edit was kept.",
    diff: "The diff",
    renamed: (model: string, param: string, name: string, sites: number) =>
      `${model} rejects \`${param}\`. Renamed to \`${name}\` in ${plural(sites, "call site")}.`,
    rejected: (model: string, param: string, sites: number) =>
      `${model} rejects \`${param}\`. Removed in ${plural(sites, "call site")}.`,
  },
  after: ({ holds, changed, broken, disputed }: Record<VerdictKind, number>) =>
    [`${holds} hold.`, changed && `${changed} still changed.`, broken && `${broken} still broken.`, disputed && `${disputed} disputed.`].filter(Boolean).join(" "),
  rerun: "Re-run five cases live",
  rerunNote: "Live calls, capped at five cases.",
  openTrace: "Open this run's trace",
  states: {
    retired: (model: string, date: string) =>
      `${model} was retired on ${date} and no old answers exist, so a case can only show that the new model answers and that the answer parses.`,
    paused: (at: string) => `Live runs are resting. Here is the last one, from ${at}.`,
    unchanged: "Saved results are unchanged.",
    resting: "Live runs are resting.",
    visitorLimit: (limit: number) => `You've run these cases ${plural(limit, "time")} this hour. Saved results are still open.`,
  },
} as const;

export const heir = {
  title: "Heir cases",
  pageTitle: (name: string) => `The heir for ${name}`,
  none: "No heir has been trained yet.",
  recordedOn: (date: string) => `Recorded ${date}`,
  sections: {
    tryIt: "Try it",
    comparison: "The comparison",
    testament: "The testament",
    training: "The training file",
    run: "The training run",
    serving: "Serving",
    shadow: "Shadow mode",
    pull: "The pull request",
  },
  checkNames: { label: "Label", meaning: "Meaning", answered: "Answered" } as Record<string, string>,
  standIn:
    "Stand-in. The old model here is gpt-4.1-mini with a fixed task prompt on the public Banking77 dataset, not a customer's fine-tune.",
  realFineTune: "A real fine-tuned model, used with its owner's permission.",
  clock: (model: string, shutdown: string, closed: string) =>
    `Old model: ${model}. Shuts down ${shutdown}. Fine-tuning closed ${closed}.`,
  testament: {
    recorded: (rows: number, date: string) =>
      `${plural(rows, "held-out row")} recorded on ${date}, while the old model still answered.`,
    columns: { input: "Input", answer: "Old answer", recorded: "Time recorded", hash: "sha256" },
    download: "Download testament (JSONL)",
  },
  training: {
    origins: (original: number, distilled: number, augmented: number) =>
      `${original.toLocaleString("en-US")} original. ${distilled.toLocaleString("en-US")} distilled from the old model. ${augmented.toLocaleString("en-US")} augmented by Adaption.`,
    originNames: { original: "Original", distilled: "Distilled", augmented: "Augmented" },
    columns: { input: "Input", answer: "Answer", origin: "Origin" },
    filter: "Filter by origin",
    noneOfOrigin: "No row has this origin.",
    read: "Rows in",
    dropped: { duplicates: "Duplicates", empty: "Empty answers", leaked: "Leaked held-out rows" },
  },
  run: {
    trainerName: "Trainer",
    base: "Base model",
    id: "Run",
    iterations: "Iterations",
    took: "Took",
    statuses: { pending: "Queued", running: "Training", succeeded: "Finished", failed: "Failed", cancelled: "Cancelled" },
    adaptionScore: (rate: string) => `Adaption's own score: ${rate} win rate on its own holdout.`,
    ownComparison: "That score is Adaption's. The table below is Legatee's, on rows the heir never saw.",
  },
  comparison: {
    matched: (matched: number, total: number) => `Heir matched the old model on ${matched} of ${total} held-out rows.`,
    againstLabels: (old: number, heirCount: number, total: number) =>
      `Against the dataset's own labels: old model ${old} of ${total}, heir ${heirCount} of ${total}.`,
    outOfList: (count: number) => `${plural(count, "answer")} from the heir ${count === 1 ? "isn't" : "aren't"} one of the dataset's 77 intents.`,
    successor: (model: string, matched: number, right: number, total: number, heirMatched: number) =>
      `${model}, the replacement OpenAI lists, was given the same prompt and rows. It matched the old model on ${matched} of ${total} and the labels on ${right}. ${matched > heirMatched ? "That's closer than the heir got. The old model in this stand-in is a prompt, and a prompt can be handed to another model. What a real fine-tune learned in training can't." : "The heir is closer to the old model."}`,
    again: (matched: number, total: number) => `Asked the same rows a second time, the old model agreed with itself on ${matched} of ${total}.`,
    byCheck: (count: number, check: string) => `${plural(count, "miss", "misses")} on the ${check.toLowerCase()} check.`,
    misses: (count: number, total: number) => (count ? `Every miss, all ${count}` : `${total} rows tested. None missed.`),
    columns: { input: "Input", old: "Old answer", heir: "Heir answer", check: "Failed check" },
  },
  stamp: { of: "of", line: "held-out rows matched" },
  tryIt: {
    ask: "Ask both",
    askHeir: "Ask the heir",
    note: "Live calls to both models.",
    noteHeir: "A live call to the heir.",
    label: "A message to the bank",
    asking: "Asking",
    wait: (p50: string, p95: string) => `The heir runs on a small shared machine. Half its answers take up to ${p50} and a few take ${p95} or more.`,
    old: (model: string) => `Old model, ${model}`,
    heir: "The heir",
    same: "Same answer.",
    different: "Different answers.",
  },
  weights: "Download the trained adapter",
  serving: "Served by llama.cpp on a Legatee host",
  servingNumbers: (rows: number, p50: string, p95: string, at: string) =>
    `Measured over ${plural(rows, "held-out row")}: half answered within ${p50}, 95 percent within ${p95}. ${at}.`,
  shadow: {
    pairs: (pairs: number, matched: number) => `${plural(pairs, "shadow pair")} received. ${matched} of ${pairs} agreed.`,
    planned: (date: string) =>
      `Once you merge the heir's pull request, the old model keeps answering your users until ${date} and the heir answers a sample of the same requests in the background.`,
    until: (date: string) =>
      `Shadow mode until ${date}. The old model answers your users. The heir answers the same requests in the background.`,
  },
  openTrace: "Open this run's trace",
  states: {
    training: (trainer: string, minutes: number) =>
      `Training on ${trainer}. Running for ${minutes} min. This page updates on its own.`,
    steps: {
      recording: () => "Recording the old model's answers. This page updates on its own.",
      loading: () => "Loading the trained heir onto its host. This page updates on its own.",
      comparing: (done: number, total: number) => `Comparing row by row. ${done} of ${total} done. This page updates on its own.`,
    },
    failed: "Nothing was changed in your repo.",
    fallback: (trainer: string, date: string, error: string) =>
      `Trained on ${trainer}. Adaption's run failed on ${date} with: ${error}.`,
    oldModelGone: (shutdown: string, recorded: string) =>
      `The old model was shut down on ${shutdown}. Its answers below were recorded on ${recorded}.`,
    unreachable: "The heir isn't answering right now. Recorded comparisons are below.",
    emptyInput: "Type a message first.",
    resting: "Live calls are resting. Recorded comparisons are below.",
    visitorLimit: (asks: number) => `You've asked ${plural(asks, "time")} this hour.`,
  },
} as const;

export const schedule = {
  title: "Schedule",
  fetchedAt: (at: string) => `Fetched ${at} from`,
  route: (target: string, since: string | null) => `Routed to ${target}${since ? ` since ${since}` : ""}`,
  noneSoon: "Nothing shuts down in the next 90 days.",
  firstRead: "This is the first read. Changes show here from the next one.",
  change: (kind: "added" | "removed" | "date" | "status" | "route", before: string | null, after: string | null) =>
    ({
      added: `Added to the page${after ? `, ${after}` : ""}`,
      removed: "No longer on the page",
      date: `Date moved from ${before ?? "none"} to ${after ?? "none"}`,
      status: `Status changed from ${before ?? "none"} to ${after ?? "none"}`,
      route: `Route changed from ${before ?? "none"} to ${after ?? "none"}`,
    })[kind],
  columns: { model: "Model ID", status: "Status", date: "Date", replacement: "Replacement" },
  next90: "Next 90 days",
  changes: "Changes since the last read",
  noChanges: (since: string) => `No changes since ${since}.`,
  seenLive: (at: string) => `Seen live ${at}`,
  stale: (provider: string, copyFrom: string) => `${provider}'s page hasn't been read since ${copyFrom}, so this list may be out of date.`,
} as const;

export const run = {
  footer: "Every run, in the open:",
  title: (id: string) => `Run ${id}`,
  heading: (subject: string) => subject,
  header: { what: "What ran", state: "State", started: "Started", took: "Took", cost: "Cost" },
  kinds: { scan: "Scan", migrate: "Migration", rerun: "Live re-run", heir: "Heir", ask: "Ask both", schedule: "Schedule read" },
  statuses: { queued: "Queued", running: "Running", waiting: "Waiting on training", succeeded: "Finished", failed: "Failed", stopped: "Stopped" },
  stillGoing: "Still going",
  failedAt: (step: string) => `Failed at ${step}.`,
  tabsLabel: "Parts of this run",
  waiting: "Nothing here yet. This page updates on its own.",
  nothing: {
    routing: "No step was routed.",
    records: "This run wrote no records.",
    memory: "This run read nothing from earlier runs and saved nothing.",
    tools: "This run called no tools.",
    guardrails: "No rule had to step in.",
  },
  schema: (type: string) => `See the ${type} schema`,
  recordName: (type: string, index: number) => `${type} ${index}`,
  json: "This run as JSON",
  tools: { ok: "OK", error: "Error" },
  tabs: {
    routing: "Routing",
    records: "Records",
    memory: "Memory",
    tools: "Tools",
    guardrails: "Guardrails",
  },
  routing: {
    judge: (model: string, pairProvider: string) =>
      `Examiner used ${model} because the pair under test is ${pairProvider}, and a judge never shares a provider with the pair it judges.`,
    code: "No model. Code check.",
  },
  memory: {
    actions: { read: "Read", write: "Saved" },
    from: (runId: string) => `From run ${runId}`,
    baseline: (model: string, runId: string) => `Read the baseline for ${model} saved by run ${runId}.`,
    reused: (count: number) => `Reused ${plural(count, "case")} whose hashes hadn't changed.`,
    rule: (count: number, model: string, param: string) =>
      `Applied ${plural(count, "known rule")}: ${model} rejects \`${param}\`.`,
  },
  guardrails: {
    rules: {
      pull_requests_only: "Pull requests only",
      forks_only: "Forks only",
      no_execution: "No execution",
      secrets: "Secrets",
      inventory_only: "Inventory files only",
      diff_budget: "Diff budget",
      spend: "Spend cap",
      rate_limit: "Rate limits",
      schema: "Schema failures",
      unverified: "Unverified claims",
      size: "Size",
      visitors: "Visitor limits",
    },
    secret: (file: string) => `Skipped \`${file}\`: secret file.`,
    spend: (cap: string, spent: string) => `Stopped the migration loop: spend cap of ${cap} reached at ${spent}.`,
    outsideInventory: (file: string) => `Refused to edit \`${file}\`: not a file in the inventory.`,
  },
} as const;

export const routing = {
  title: "Routing",
  intro: "A router written in code picks who handles each step, by step type, provider and status.",
  noModelShare: (percent: number) => `${percent}% of steps used no model.`,
  columns: { agent: "Agent", job: "Job", model: "Model", rule: "Rule", fallback: "Fallback" },
  noFallback: "None",
  byAgent: "Steps by agent",
  byModel: "Steps by model",
  noModel: "No model",
} as const;

export const records = {
  title: "Records",
  intro: "Everything a run writes down has a schema. Each one below is read from the code, beside a real record.",
  instance: (runId: string) => `One real record, from run ${runId}`,
  noInstance: "No run has written one yet.",
  schema: "The schema",
  source: "Defined in",
} as const;

export const memory = {
  title: "Memory",
  intro: "Three stores. Each run reads them when it starts and adds to them when it ends.",
  stores: {
    snapshots: "Schedule snapshots",
    baseline: "Per-repo baseline",
    rejected_params: "Rejected parameters",
  },
  holds: {
    snapshots: "Every fetch of a provider's schedule page, with its hash. The next read is compared with the last one.",
    baseline: "The old model's answers for each repo, by case hash. They stay usable after the model is gone.",
    rejected_params: "Parameters a model has refused, with the provider's own error. The daily read sends gpt-6-luna one small test call per parameter to find them, and a migration adds any it runs into. If a case uses a known one, it's left out before the first call.",
  },
  saved: "Saved",
  used: "Used later",
  notSaved: "Nothing has been saved yet.",
  notUsed: "No later run has used it yet.",
  movedDates: (provider: string, dates: number, since: string) => `${provider} moved ${plural(dates, "date")} since ${since}`,
  learned: (model: string, param: string, date: string, runs: number) =>
    `${model} rejects \`${param}\`. Learned from a 400 on ${date}${runs ? `, applied before the first call in ${plural(runs, "later run")}` : ""}.`,
} as const;

export const tools = {
  title: "Tools",
  intro: "Every tool an agent can call, what it can touch, and how long it takes.",
  columns: { tool: "Tool", touches: "Can touch", calls: "Calls", errors: "Errors", duration: "Duration", status: "Status", p50: "p50", p95: "p95", when: "When", run: "Run" },
  latest: "Latest 100 calls",
  touches: {
    "repo.clone": "GitHub, read only, inside a sandbox",
    "repo.read": "Files in the sandbox, read only",
    "schedule.fetch": "The three public schedule pages",
    "provider.call": "The two models in the pair",
    "provider.model": "One model, to see which one answers",
    "judge.compare": "A judge from another provider",
    "agent.ask": "The Collector's and Drafter's models",
    "files.patch": "Copies of the inventory's files, in memory",
    "blob.put": "Legatee's private file store",
    "adaption.upload": "A dataset on Adaption",
    "adaption.train": "A training run on Adaption",
    "adaption.status": "That run's status, read only",
    "adaption.download": "That run's checkpoint",
    "heir.load": "The heir host's adapter folder",
    "heir.ask": "The heir",
    "github.branch": "A new legatee/ branch",
    "github.commit": "A commit no branch points to yet",
    "github.pull": "A new pull request",
  },
} as const;

export const guardrails = {
  title: "Guardrails",
  totals: (branches: number, pushes: number) =>
    `${branches ? `The site has written ${plural(branches, "branch", "branches")}, ${pushes ? pushes.toLocaleString("en-US") : "none"} of them a default branch.` : "The site hasn't written a branch yet."} It has no code that merges, force pushes or runs a repo's files.`,
  scripted: "The pull requests on the three case forks were opened from the author's machine with the same code, so they aren't in these counts.",
  latest: "Latest",
  never: "This rule hasn't had to step in yet.",
  tests: "See the test that triggers it.",
  rules: {
    pull_requests_only: "Legatee writes only to its own legatee/ branches. It never pushes to a default branch, never merges and never force pushes. A pull request opens only after a person's press.",
    forks_only: "A repo gets a pull request only when its owner installed the App. Public repos are worked on through forks.",
    no_execution: "Nothing from a scanned repo is installed, imported or run.",
    secrets: "Secret files and anything the repo ignores are skipped. Strings shaped like keys are cut before any text is stored or sent to a model.",
    inventory_only: "An edit to a file outside the inventory is refused.",
    diff_budget: "A migration can touch at most 20 files and 400 lines.",
    spend: "Every provider call is checked against a cap per run and a cap per day.",
    rate_limit: "One wait on a 429, for the time the provider states. Then it stops.",
    schema: "A model's answer that doesn't fit its schema gets one retry with the error. Then the step is blocked.",
    unverified: "A claim with no live call behind it says so.",
    size: "Repos over 200 MB and files over 1 MB are skipped and listed.",
    visitors: "Visitors get a set number of scans, re-runs and questions each hour.",
  },
} as const;

export const connect = {
  title: "Connect",
  intro: "Legatee reads the repos you install it on and opens pull requests there, only when you press the button.",
  first: "First, tell GitHub who you are.",
  signedIn: (login: string) => `Signed in as ${login}.`,
  signInFailed: "GitHub didn't finish the sign-in. Try it again.",
  second: "Then choose which repos Legatee can read and open pull requests on.",
  repos: "Your repos",
  noRepos: "No repo yet. Install Legatee on one.",
  reposFailed: "GitHub didn't list your repos. Reload the page.",
  private: "Private",
  signIn: "Sign in with GitHub",
  install: "Install Legatee on a repo",
} as const;

export const repoApp = {
  migrate: "Migrate",
  trainHeir: "Train an heir",
  signInFirst: "Sign in to open this repo.",
  scanAgain: "Scan again",
  earlier: "Earlier runs",
  starting: "Starting",
  cancel: "Cancel",
  openHeir: "Open the heir case",
  heirKey: "This is your heir's key. It's shown once, so copy it now.",
  form: {
    training: "Training file (JSONL, up to 4 MB)",
    fileId: "Or a saved OpenAI file ID",
    heldOut: "Held-out rows (JSONL)",
    heldOutNote: "Leave it empty and Legatee holds out 10 percent of the training rows.",
    base: "Base model",
    augment: "Let Adaption add rows if there are too few",
    estimate: "Recording the old model's answers is billed to your key and stops at the spend cap. Training is billed to Legatee's Adaption account.",
    seeEstimate: "See the cost",
    estimated: ({ read, kept, heldOut, added, recordingUsd }: HeirEstimate) =>
      `${kept.toLocaleString("en-US")} of ${plural(read, "training row")} kept.${added ? ` Adaption adds ${added.toLocaleString("en-US")}.` : ""} Recording ${plural(heldOut, "held-out answer")} costs about ${recordingUsd === null ? "an unknown amount, since no price is known for this model" : `$${Math.max(recordingUsd, 0.01).toFixed(2)}`} on your key.`,
    notServed: (model: string) => `${model} (this heir host can't serve it)`,
    keyFor: (provider: string) => `${provider} key`,
    successor: "Successor",
    spendCap: "Spend cap",
    iterationCap: "Iteration cap",
    providerKey: "Provider key",
    providerKeyNote: "Used for this run, then deleted. Legatee's own agents read the prompts too, on OpenAI and on Google's free tier, where Google may use them to improve its products.",
  },
  openPullRequest: "Open pull request",
  opening: "Opening",
  nothingPushed: "Nothing is pushed until you press this.",
  states: {
    notInstalled: "Install Legatee on this repo first.",
    tooMany: (limit: number, scope: "visitor" | "day") =>
      scope === "visitor" ? `You've started ${plural(limit, "run")} this hour. Wait for the next hour.` : "Legatee has started all the runs it can today. Try again tomorrow.",
    badRequest: "That request is missing something. Check the form and try again.",
    keyRefused: (provider: string, status: number) => `${provider} refused that key: ${status}.`,
    invalidLine: (line: number, reason: string) => `Line ${line}: ${reason}`,
    tooFewRows: (needed: number, have: number) =>
      `Adaption needs ${needed.toLocaleString("en-US")} rows. You have ${have.toLocaleString("en-US")}. Add ${(needed - have).toLocaleString("en-US")} more by recording the old model on more of your inputs, or let Adaption add them.`,
    needsFile: "Upload a training file or paste a saved OpenAI file ID.",
    fileRefused: (id: string, status: number) => `OpenAI refused file ${id}: ${status}.`,
    notFineTune: (model: string) => `${model} isn't on OpenAI's schedule, so its shutdown date isn't known.`,
    alreadyOpen: (number: number) => `A Legatee pull request is already open on this repo: #${number}.`,
  },
} as const;

export const pullRequest = {
  title: (from: string, to: string, date: string) => `Move ${from} to ${to} before ${date}`,
  heirTitle: (from: string, date: string) => `Move ${from} to a trained heir, shadow mode until ${date}`,
  titleGone: (from: string, to: string) => `Move ${from} to ${to}`,
  dying: {
    dying: (model: string, date: string, provider: string, url: string) =>
      `\`${model}\` shuts down on ${date}. [${provider}'s page](${url})`,
    retired: (model: string, date: string, provider: string, url: string) =>
      `\`${model}\` was retired on ${date}. Calls that name it fail. [${provider}'s page](${url})`,
    rerouted: (model: string, date: string, provider: string, url: string) =>
      `${provider} lists \`${model}\` as rerouted since ${date}. Calls that name it are answered by another model, or refused. [${provider}'s page](${url})`,
  },
  none: "None",
  fromRepo: "Repo",
  oldAnswer: "Old answer",
  newAnswer: "New answer",
  counts: (total: number, fromRepo: number, generated: number) =>
    `${plural(total, "case")}. ${fromRepo} from the repo, ${generated} generated by Legatee and labelled.`,
  verdicts: (counts: Record<VerdictKind, number>) =>
    `${counts.holds} hold. ${counts.changed} changed. ${counts.broken} broken. ${counts.disputed} disputed.${counts.not_run ? ` ${counts.not_run} not run.` : ""}`,
  alsoDying: (model: string, places: string, status: string) => `\`${model}\` at ${places} is also ${status}. This pull request doesn't move it.`,
  skipped: (count: number, reason: string) => `${plural(count, "case")} not run. ${reason}`,
  baseline: (path: string, answers: number) =>
    answers
      ? `${plural(answers, "answer")} from the old model saved in \`${path}\`. Legatee keeps a copy, and its next migration of this repo compares against them.`
      : "No old answers could be saved. The old model no longer answers.",
  heirNow: (model: string, date: string, provider: string, url: string) =>
    `\`${model}\` shuts down on ${date} and fine-tuning is closed, so it has no successor. [${provider}'s page](${url})`,
  heirChanged: {
    wrapper: (file: string) => `\`${file}\`: a wrapper to put around the call. The old model answers until the cutover date, the heir from it.`,
    config: "`.legatee/legatee.json`: the heir's address, the cutover date and the sample rate. Edit it there.",
    testament: (rows: number) => `\`.legatee/testament/testament.jsonl\`: ${plural(rows, "recorded answer")} from the old model, with hashes.`,
  },
  heirEvidence: (matched: number, total: number, trainer: string) =>
    `Trained on ${trainer}. Heir matched the old model on ${matched} of ${total} held-out rows. Every miss is below.`,
  heirSends: (rate: number) =>
    `What is sent to Legatee: for ${Math.round(rate * 100)} percent of calls, the messages, the old answer and the heir's answer. Set \`sampleRate\` to 0 to send nothing before the cutover date.`,
  heirKey: "Set `LEGATEE_HEIR_KEY` to this heir's key before you merge. The key isn't in this pull request.",
  heirUnchecked: "The wrapper isn't wired into a call site yet. That edit is yours.",
  scanned: (commit: string) => `Scanned at commit \`${commit}\`. Legatee read this repo and ran nothing in it.`,
  headings: {
    dying: "What is dying and when",
    changed: "What changed",
    ids: "IDs",
    parameters: "Parameters",
    prompts: "Prompts",
    evidence: "Evidence",
    unchecked: "What wasn't checked",
    baseline: "Baseline",
    trace: "Trace",
  },
} as const;

export const docs = {
  title: "Docs",
  limits: "Known limits are in the README",
  pages: docPages,
} as const;
