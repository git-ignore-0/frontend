export function isStoreOrderShareToken(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && !/[^a-f0-9]/.test(value);
}

export function parseStoreOrderShareFragment(hash: string): string | null {
  const prefix = "#token=";
  if (!hash.startsWith(prefix)) return null;
  const token = hash.slice(prefix.length);
  return isStoreOrderShareToken(token) ? token : null;
}
