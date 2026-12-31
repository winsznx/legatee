import { scan as copy } from "@/content/copy";
import { providerNames, longDate, stamp } from "@/lib/format";
import type { Finding, Inventory } from "@/lib/schemas/scan";
import { Status, Typed } from "./marks";

function detail(finding: Finding): string | null {
  const { status, seen, reroute, date, fineTuneBase, modelId } = finding;
  if (status === "rerouted" && seen) return copy.reroutedSeen(modelId, seen.answeredBy, stamp(seen.at));
  if (status === "rerouted" && reroute) return reroute.since ? copy.reroutedListed(reroute.target, longDate(reroute.since)) : copy.reroutedListedNow(reroute.target);
  if (status === "no_successor" && fineTuneBase && date) return copy.noSuccessor(fineTuneBase, longDate(date));
  return null;
}

const order: Record<Finding["status"], number> = { no_successor: 0, retired: 1, rerouted: 2, dying: 3, unknown: 4, fine: 5 };

export const bySeverity = (findings: readonly Finding[]) =>
  [...findings].sort((a, b) => order[a.status] - order[b.status] || (a.date ?? "9").localeCompare(b.date ?? "9") || a.file.localeCompare(b.file) || a.line - b.line);

export function InventoryTable({ inventory, rows, action }: { inventory: Pick<Inventory, "repo" | "commit" | "findings">; rows?: number; action?: (finding: Finding) => React.ReactNode }) {
  const { columns, callKinds } = copy;
  return (
    <table className="ledger ledger-stack">
      <thead>
        <tr>
          <th scope="col">{columns.model}</th>
          <th scope="col">{columns.provider}</th>
          <th scope="col">{columns.status}</th>
          <th scope="col">{columns.date}</th>
          <th scope="col">{columns.replacement}</th>
          <th scope="col">{columns.location}</th>
          <th scope="col">{columns.call}</th>
        </tr>
      </thead>
      <tbody>
        {bySeverity(inventory.findings)
          .slice(0, rows)
          .map((finding) => {
            const note = detail(finding);
            return (
              <tr key={`${finding.file}:${finding.line}:${finding.modelId}`}>
                <td data-label={columns.model}>
                  <Typed>{finding.modelId}</Typed>
                </td>
                <td data-label={columns.provider}>{providerNames[finding.provider]}</td>
                <td data-label={columns.status}>
                  <span>
                    <Status kind={finding.status} date={finding.date} />
                    {note && <span className="block text-faded">{note}</span>}
                    {action?.(finding)}
                  </span>
                </td>
                <td data-label={columns.date}>{finding.date && <span className="whitespace-nowrap">{longDate(finding.date)}</span>}</td>
                <td data-label={columns.replacement}>{finding.replacements.length > 0 && <Typed>{finding.replacements.join(", ")}</Typed>}</td>
                <td data-label={columns.location}>
                  <a href={`https://github.com/${inventory.repo}/blob/${inventory.commit}/${finding.file}#L${finding.line}`} className="typed">
                    {finding.file}:{finding.line}
                  </a>
                </td>
                <td data-label={columns.call}>{callKinds[finding.call]}</td>
              </tr>
            );
          })}
      </tbody>
    </table>
  );
}
