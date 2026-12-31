import { loadSchedules } from "@/lib/schedule/load";

export async function GET() {
  const { lists, changes, since, replayed } = await loadSchedules();
  return Response.json({ label: replayed ? "Replayed run" : null, since, changes, snapshots: lists.map(({ snapshot }) => snapshot) });
}
