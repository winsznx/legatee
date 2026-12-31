const spacingMs = 4_300;
let nextCall = 0;

export async function takeGoogleSlot(): Promise<void> {
  const at = Math.max(Date.now(), nextCall);
  nextCall = at + spacingMs;
  await new Promise<void>((resolve) => setTimeout(resolve, at - Date.now()));
}
