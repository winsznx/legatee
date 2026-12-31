"use client";

import { useState } from "react";
import { site } from "@/content/copy";

export function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="max-w-4xl bg-sheet">
      <pre className="overflow-x-auto p-4 text-[0.85rem] leading-snug">{text}</pre>
      <button
        type="button"
        className="w-full border-t border-rule px-4 py-2.5 text-left underline underline-offset-4"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        }}
      >
        {copied ? site.copied : site.copy}
      </button>
    </div>
  );
}
