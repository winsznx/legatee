import { llmsIndex } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(llmsIndex(new URL(request.url).origin), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
