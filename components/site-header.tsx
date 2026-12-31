import Link from "next/link";
import { site } from "@/content/copy";

const links = [
  ["/heir", site.nav.heir],
  ["/cases", site.nav.cases],
  ["/scan", site.nav.scan],
  ["/schedule", site.nav.schedule],
  ["/docs", site.nav.docs],
] as const;

export function SiteHeader() {
  return (
    <header className="h-14 border-b border-ink bg-paper">
      <nav aria-label={site.navLabel} className="flex h-full items-center gap-5 px-4 lg:px-14">
        <Link href="/" className="text-xl no-underline">
          {site.name}
        </Link>
        <ul className="ml-auto flex items-center gap-4 text-[0.92rem] lg:gap-7">
          {links.map(([href, label], index) => (
            <li key={href} className={index > 2 ? "max-sm:hidden" : undefined}>
              <Link href={href} className="py-3 no-underline hover:underline">
                {label}
              </Link>
            </li>
          ))}
          <li className="max-sm:hidden">
            <Link href="/connect" className="py-3 no-underline hover:underline">
              {site.nav.connect}
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
