import Link from "next/link";
import type { ReactNode } from "react";

const inlinePattern = /(`[^`]+`|\[[^\]]+\]\([^)]+\))/;

export function Inline({ text }: { text: string }): ReactNode {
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
