import { llmsFull } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(llmsFull(new URL(request.url).origin), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
