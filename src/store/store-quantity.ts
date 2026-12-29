import {WEIGHT_DECIMAL_DIGITS, WEIGHT_WHOLE_DIGITS} from "../lib/weight-draft.ts";

export type StoreSaleMode = "unit" | "weight";

export const GRAMS_PER_KG = 1_000;
export const STORE_MAX_WEIGHT_GRAMS = 2_147_483_647;

export function isStoreSaleMode(value: unknown): value is StoreSaleMode {
  return value === "unit" || value === "weight";
}

export function storePriceBasis(mode: StoreSaleMode): 1 | 1000 {
  return mode === "weight" ? GRAMS_PER_KG : 1;
}

export function storeWeightSeparator(locale: "vi" | "en") {
  return locale === "vi" ? "," : ".";
}

function readWeightDraft(raw: string, locale: "vi" | "en") {
  const [whole, fraction, extra] = raw.split(storeWeightSeparator(locale));
  const decimal = fraction ?? "";
  if (extra !== undefined || whole.length > WEIGHT_WHOLE_DIGITS || decimal.length > WEIGHT_DECIMAL_DIGITS || /\D/.test(whole + decimal)) return null;
  const grams = Number(whole) * GRAMS_PER_KG + Number(decimal.padEnd(3, "0"));
  return grams <= STORE_MAX_WEIGHT_GRAMS ? {grams, complete: raw.length > 0 && fraction !== ""} : null;
}

export function parseStoreWeightKg(raw: string, locale: "vi" | "en"): number | null {
  const draft = readWeightDraft(raw, locale);
  return draft?.complete && draft.grams > 0 ? draft.grams : null;
}

export function storeLineSubtotalExactVnd(mode: StoreSaleMode, quantity: number, priceVnd: number): bigint {
  const basis = storePriceBasis(mode);
  return (BigInt(quantity) * BigInt(priceVnd) + BigInt(Math.floor(basis / 2))) / BigInt(basis);
}

export function storeLineSubtotalVnd(mode: StoreSaleMode, quantity: number, priceVnd: number): number {
  return Number(storeLineSubtotalExactVnd(mode,quantity,priceVnd));
}
