import type { ReactNode } from "react";

export function Page({ children }: { children: ReactNode }) {
  return <div className="foolscap gutter mx-auto min-h-full max-w-7xl py-8 lg:py-14">{children}</div>;
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-12 scroll-mt-6 lg:mt-16">
      <h2 className="mb-4">{title}</h2>
      {children}
    </section>
  );
}

export function Scroll({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
      {children}
    </div>
  );
}
