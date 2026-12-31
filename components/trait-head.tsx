import { stamp } from "@/lib/format";
import { Label } from "./marks";

export function TraitHead({ title, line, replayedAt }: { title: string; line: string; replayedAt: string | null }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="mt-4 max-w-3xl text-xl">{line}</p>
      {replayedAt && (
        <p className="mt-3">
          <Label kind="replayed">{stamp(replayedAt)}</Label>
        </p>
      )}
    </>
  );
}
