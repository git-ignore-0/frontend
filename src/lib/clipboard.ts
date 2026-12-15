/** Call from a user gesture with the canonical value, including any significant whitespace. */
export async function copyTextToClipboard(value: string): Promise<void> {
  if (!value.trim() || !globalThis.navigator?.clipboard?.writeText) throw new Error("copy_failed");
  await navigator.clipboard.writeText(value);
}
