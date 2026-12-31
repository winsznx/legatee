import Link from "next/link";
import type { ReactNode } from "react";
import { Scroll } from "./page";

const inlinePattern = /(`[^`]+`|\[[^\]]+\]\([^)]+\))/;

function Inline({ text }: { text: string }): ReactNode {
  return text.split(inlinePattern).map((part, index) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      return (
        <Link key={index} href={link[2] ?? ""} className="underline decoration-oxblood underline-offset-4">
          {link[1]}
        </Link>
      );
    }
    return part.startsWith("`") ? (
      <code key={index} className={`typed ${part.length < 24 ? "whitespace-nowrap" : "break-words"}`}>
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    );
  });
}

const cellsOf = (line: string) => line.slice(1, -1).split(" | ").map((cell) => cell.replace(/^\||\|$/g, "").trim());

function Table({ lines }: { lines: string[] }) {
  const [head = [], , ...rows] = lines.map(cellsOf);
  return (
    <Scroll label={head.join(", ")}>
      <table className="ledger my-6 w-full">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell}>{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) => (
                <td key={index}>
                  <Inline text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

function Block({ text }: { text: string }) {
  const lines = text.split("\n");
  if (text.startsWith("```")) {
    return (
      <pre tabIndex={0} className="typed my-5 overflow-x-auto bg-sheet p-4">
        {lines.slice(1, -1).join("\n")}
      </pre>
    );
  }
  if (text.startsWith("## ")) return <h2 className="mt-10 mb-3">{text.slice(3)}</h2>;
  if (text.startsWith("|")) return <Table lines={lines} />;
  const List = text.startsWith("- ") ? "ul" : /^1\. /.test(text) ? "ol" : null;
  if (!List) {
    return (
      <p className="my-4">
        <Inline text={text} />
      </p>
    );
  }
  return (
    <List className={`my-4 grid gap-2 pl-6 ${List === "ul" ? "list-disc" : "list-decimal"}`}>
      {lines.map((line) => (
        <li key={line}>
          <Inline text={line.replace(/^(- |\d+\. )/, "")} />
        </li>
      ))}
    </List>
  );
}

const blocksOf = (text: string) => text.match(/```[\s\S]*?```|(?:(?!```)[^\n]+(?:\n(?!```)[^\n]+)*)/g) ?? [];

export function Prose({ text }: { text: string }) {
  return (
    <div className="max-w-3xl text-lg leading-relaxed">
      {blocksOf(text).map((block, index) => (
        <Block key={index} text={block} />
      ))}
    </div>
  );
}
