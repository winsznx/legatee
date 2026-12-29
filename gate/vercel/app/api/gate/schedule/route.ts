import { readSchedule } from "@/lib/schedule/sources";
import { Provider } from "@/lib/schemas/status";

export const dynamic = "force-dynamic";

export async function GET() {
  const results = await Promise.allSettled(Provider.options.map(readSchedule));
  return Response.json({
    region: process.env.VERCEL_REGION ?? null,
    results: results.map((result, index) =>
      result.status === "fulfilled"
        ? result.value
        : { provider: Provider.options[index], error: String(result.reason) },
    ),
  });
}
