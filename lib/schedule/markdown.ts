export class ScheduleShapeError extends Error {}

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function isoDate(text: string): string | null {
  const match = /\b([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4})\b/.exec(text);
  if (!match) return null;
  const month = months.indexOf(match[1]!.toLowerCase());
  if (month < 0) return null;
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[2]!.padStart(2, "0")}`;
}

export function modelIds(text: string): string[] {
  const codes = [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
  return [...new Set(codes.filter((code) => /^[a-z0-9][a-z0-9.\-]*$/i.test(code)))];
}

export interface MarkdownTable {
  header: string[];
  rows: string[][];
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

export function markdownTables(page: string): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let current: string[][] = [];
  for (const line of [...page.split("\n"), ""]) {
    if (line.trim().startsWith("|")) {
      current.push(cells(line));
      continue;
    }
    const [header, divider, ...rows] = current;
    if (header && divider?.every((cell) => /^:?-+:?$/.test(cell))) tables.push({ header, rows });
    current = [];
  }
  return tables;
}

export function column(table: MarkdownTable, name: RegExp): number {
  return table.header.findIndex((cell) => name.test(cell));
}
