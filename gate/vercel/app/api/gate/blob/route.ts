import { del, get, put } from "@vercel/blob";

export async function POST() {
  const body = `gate ${new Date().toISOString()}`;
  const blob = await put("gate/round-trip.txt", body, { access: "private", addRandomSuffix: true });
  const anonymous = await fetch(blob.url);
  const read = await get(blob.pathname, { access: "private" });
  const text = read ? await new Response(read.stream).text() : null;
  await del(blob.url);
  return Response.json({ match: text === body, anonymousStatus: anonymous.status });
}
