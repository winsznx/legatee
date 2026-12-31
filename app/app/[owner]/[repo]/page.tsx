import type { Metadata } from "next";
import Link from "next/link";
import { ConnectedRepo } from "@/components/connected-repo";
import { Page, Section } from "@/components/page";
import { connect, repoApp as copy, run as runCopy } from "@/content/copy";
import { readSession } from "@/lib/auth/session";
import { canUse } from "@/lib/github/user";
import { stamp } from "@/lib/format";
import { AdaptionTrainer } from "@/lib/heir/trainer/adaption";
import { runsOf } from "@/lib/store/queries";

export async function generateMetadata({ params }: PageProps<"/app/[owner]/[repo]">): Promise<Metadata> {
  const { owner, repo } = await params;
  return { title: `${owner}/${repo}` };
}

async function baseModels(): Promise<string[]> {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) return [];
  const models = await new AdaptionTrainer(key).baseModels();
  return models.map((model) => model.id).sort((a, b) => Number(b.startsWith("Qwen/Qwen3.5")) - Number(a.startsWith("Qwen/Qwen3.5")) || a.localeCompare(b));
}

export default async function RepoPage({ params }: PageProps<"/app/[owner]/[repo]">) {
  const { owner, repo } = await params;
  const name = `${owner}/${repo}`;
  const session = await readSession();
  const allowed = session && (await canUse(session.token, name).catch(() => false));
  if (!session || !allowed) {
    return (
      <Page>
        <h1 className="break-words">{name}</h1>
        <p className="mt-5 text-lg">{session ? copy.states.notInstalled : copy.signInFirst}</p>
        <Link href="/connect" className="press mt-5">
          {session ? connect.install : connect.signIn}
        </Link>
      </Page>
    );
  }
  const [runs, bases] = await Promise.all([runsOf(name, session.login), baseModels().catch(() => [])]);
  const lastScan = runs.find((run) => run.kind === "scan" && run.status === "succeeded")?.summary;
  return (
    <Page>
      <h1 className="break-words">{name}</h1>
      <ConnectedRepo repo={name} inventory={lastScan?.kind === "scan" ? lastScan.inventory : null} baseModels={bases} />
      {runs.length > 0 && (
        <Section title={copy.earlier}>
          <ul className="max-w-3xl border-t border-ink">
            {runs.map((run) => (
              <li key={run.id} className="flex flex-wrap gap-x-6 border-b border-rule py-2">
                <Link href={run.kind === "migrate" ? `/app/${name}/runs/${run.id}` : `/runs/${run.id}`}>{runCopy.kinds[run.kind]}</Link>
                <span>{runCopy.statuses[run.status]}</span>
                <span className="typed text-faded">{stamp(run.startedAt)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
