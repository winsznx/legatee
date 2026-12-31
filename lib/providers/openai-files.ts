export class FileRefusedError extends Error {
  constructor(
    readonly id: string,
    readonly status: number,
  ) {
    super(`OpenAI refused file ${id}: ${status}`);
  }
}

export async function readOpenAiFile(id: string, key: string): Promise<string> {
  const response = await fetch(`https://api.openai.com/v1/files/${encodeURIComponent(id)}/content`, {
    headers: { authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new FileRefusedError(id, response.status);
  return response.text();
}
