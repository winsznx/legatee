export const callTimeoutMs = 60_000;
const connectAttempts = 3;

export async function post(url: string, headers: Record<string, string>, body: unknown): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(callTimeoutMs),
      });
    } catch (error) {
      if (attempt === connectAttempts || !neverConnected(error)) throw error;
    }
  }
}

function neverConnected(error: unknown): boolean {
  if (!(error instanceof TypeError) || !(error.cause instanceof Error)) return false;
  const code = "code" in error.cause ? error.cause.code : undefined;
  return code === "UND_ERR_CONNECT_TIMEOUT" || code === "ENOTFOUND" || code === "ECONNREFUSED";
}
