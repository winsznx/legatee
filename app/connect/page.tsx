import type { Metadata } from "next";
import Link from "next/link";
import { Page, Section } from "@/components/page";
import { connect as copy } from "@/content/copy";
import { readSession } from "@/lib/auth/session";
import { installedRepos } from "@/lib/github/user";

export const metadata: Metadata = { title: copy.title };

const installUrl = "https://github.com/apps/legatee-winsznx/installations/new";

export default async function ConnectPage({ searchParams }: PageProps<"/connect">) {
  const [{ error }, session] = [await searchParams, await readSession()];
  const repos = session ? await installedRepos(session.token).catch(() => null) : null;
  return (
    <Page>
      <h1>{copy.title}</h1>
      <p className="mt-4 max-w-2xl text-xl">{copy.intro}</p>
      {error && <p className="mt-4 text-oxblood">{copy.signInFailed}</p>}
      <ol className="mt-10 max-w-3xl border-t border-ink">
        <li className="flex flex-wrap items-center justify-between gap-4 border-b border-rule py-5">
          <span className="text-lg">{session ? copy.signedIn(session.login) : copy.first}</span>
          {!session && (
            <a href="/api/auth/github" className="press">
              {copy.signIn}
            </a>
          )}
        </li>
        <li className="flex flex-wrap items-center justify-between gap-4 border-b border-rule py-5">
          <span className="max-w-md text-lg">{copy.second}</span>
          <a href={installUrl} className={session ? "press" : "press press-quiet"}>
            {copy.install}
          </a>
        </li>
      </ol>
      {session && (
        <Section title={copy.repos}>
          {repos === null && <p className="text-oxblood">{copy.reposFailed}</p>}
          {repos?.length === 0 && <p>{copy.noRepos}</p>}
          <ul className="max-w-3xl border-t border-ink">
            {repos?.map((repo) => (
              <li key={repo.fullName} className="flex justify-between gap-4 border-b border-rule">
                <Link href={`/app/${repo.fullName}`} className="typed flex-1 py-3">
                  {repo.fullName}
                </Link>
                {repo.private && <span className="py-3 text-faded">{copy.private}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
