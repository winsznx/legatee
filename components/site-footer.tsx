import Link from "next/link";
import { run, site, routing, records, memory, tools, guardrails } from "@/content/copy";
import { ThemeSwitch } from "./theme-switch";

const traits = [
  ["/routing", routing.title],
  ["/records", records.title],
  ["/memory", memory.title],
  ["/tools", tools.title],
  ["/guardrails", guardrails.title],
] as const;

const more = [
  ["/schedule", site.nav.schedule],
  ["/docs", site.nav.docs],
  ["/connect", site.nav.connect],
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-ink px-4 py-8 text-[0.92rem] lg:px-14">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <span className="basis-full text-faded italic sm:basis-auto">{run.footer}</span>
        {[...traits, ...more].map(([href, label]) => (
          <Link key={href} href={href} className="py-2 underline-offset-4 hover:underline">
            {label}
          </Link>
        ))}
        <a href={site.repo} className="py-2 underline-offset-4 hover:underline">
          {site.source}
        </a>
        <ThemeSwitch />
      </div>
    </footer>
  );
}
