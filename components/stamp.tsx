import { heir as copy } from "@/content/copy";

export function Stamp({ matched, total, className = "" }: { matched: number; total: number; className?: string }) {
  return (
    <p
      className={`struck inline-grid -rotate-3 place-items-center border-4 border-double border-stamp px-5 py-3 text-center text-stamp ${className}`}
    >
      <span className="font-mono text-[clamp(2.4rem,1.6rem+3.4vw,4.6rem)] leading-none font-bold">
        {matched}
        <span className="text-[0.5em] font-normal"> {copy.stamp.of} </span>
        {total}
      </span>
      <span className="mt-1 text-[0.95rem] leading-tight">{copy.stamp.line}</span>
    </p>
  );
}
