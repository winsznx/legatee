import { get, put } from "@vercel/blob";

export const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export async function putPrivate(path: string, body: string | Buffer | ReadableStream<Uint8Array>, contentType: string): Promise<string> {
  const { pathname } = await put(path, body, { access: "private", contentType, allowOverwrite: true });
  return pathname;
}

export async function readPrivate(path: string): Promise<string | null> {
  const file = await get(path, { access: "private" });
  return file?.stream ? new Response(file.stream).text() : null;
}

export async function streamPrivate(path: string): Promise<ReadableStream<Uint8Array> | null> {
  return (await get(path, { access: "private" }))?.stream ?? null;
}
