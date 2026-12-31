import type { ReactNode } from "react";
import { baselineWords, dyingOn, labelWords, statusWords, verdictWords } from "@/content/copy";
import { longDate } from "@/lib/format";
import type { BaselineKind, LabelKind, StatusKind, VerdictKind } from "@/lib/schemas/status";

const paths = {
  cross: "M4 4l8 8M12 4l-8 8",
  turn: "M3 11V8a3 3 0 0 1 3-3h7M10 2l3 3-3 3",
  hourglass: "M4 2h8M4 14h8M5 2c0 4 6 8 6 12M11 2c0 4-6 8-6 12",
  tick: "M3 8.5l3.5 3.5L13 4.5",
  bar: "M3 8h10M8 3v10",
  question: "M5.5 6a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.8-1.1 1.8M8 13v.2",
  delta: "M8 3l5.5 10h-11z",
  scales: "M8 2v12M3 5h10M3 5l-1.5 4h3zM13 5l-1.5 4h3z",
  dash: "M4 8h8",
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="inline-block size-[0.95em] shrink-0 translate-y-[0.12em] fill-none stroke-current" strokeWidth="1.6">
      <path d={paths[name]} />
    </svg>
  );
}

const statusIcons: Record<StatusKind, keyof typeof paths> = {
  retired: "cross",
  rerouted: "turn",
  dying: "hourglass",
  fine: "tick",
  no_successor: "bar",
  unknown: "question",
};
const grave = new Set<StatusKind | VerdictKind>(["retired", "no_successor", "broken", "changed"]);

export function Status({ kind, date }: { kind: StatusKind; date?: string | null }) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 ${grave.has(kind) ? "text-oxblood" : ""}`}>
      <Icon name={statusIcons[kind]} />
      <span>{kind === "dying" && date ? dyingOn(longDate(date)) : statusWords[kind]}</span>
    </span>
  );
}

const verdictIcons: Record<VerdictKind, keyof typeof paths> = { holds: "tick", changed: "delta", broken: "cross", disputed: "scales", not_run: "dash" };

export function Verdict({ kind }: { kind: VerdictKind }) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 whitespace-nowrap ${grave.has(kind) ? "text-oxblood" : ""}`}>
      <Icon name={verdictIcons[kind]} />
      <span>{verdictWords[kind]}</span>
    </span>
  );
}

export function Label({ kind, children }: { kind: LabelKind; children?: ReactNode }) {
  return (
    <span className="inline-block border border-stamp px-1.5 text-[0.82rem] leading-6 whitespace-nowrap text-oxblood">
      {labelWords[kind]}
      {children && <> {children}</>}
    </span>
  );
}

export const Baseline = ({ kind }: { kind: BaselineKind }) => <span className="whitespace-nowrap">{baselineWords[kind]}</span>;

export const Typed = ({ children }: { children: ReactNode }) => <span className="typed">{children}</span>;
