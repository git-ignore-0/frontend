import type {StoreProductCard} from "./store-model";
import {STORE_MAX_WEIGHT_GRAMS, type StoreSaleMode} from "./store-quantity.ts";

/** Matches the Store checkout line quantity limits enforced by Core. */
export const STORE_MAX_LINE_QUANTITY = 999;
export const STORE_MAX_ORDER_LINES = 50;
export const STORE_MAX_ORDER_NOTE_LENGTH = 120;

/** The note as Core stores it: LF line breaks, no outer space. */
export const normalizeOrderNote = (note: string) => note.replace(/\r\n?/g, "\n").trim();
/** Core counts characters, not UTF-16 units, so an emoji is one. */
export const orderNoteLength = (note: string) => Array.from(note).length;
export const orderNoteTooLong = (note: string) => orderNoteLength(normalizeOrderNote(note)) > STORE_MAX_ORDER_NOTE_LENGTH;

export type StorePurchaseBounds = {min: number; max: number};
type ProductCapacity = {
  sale_mode?: StoreSaleMode;
  min_order_quantity?: number;
  available_quantity: number;
};
type PurchaseSnapshot = ProductCapacity & Pick<StoreProductCard,"retail_price_vnd"|"sale_configuration_fingerprint">;

export function storeQuantityCap(mode: StoreSaleMode) {
  return mode === "weight" ? STORE_MAX_WEIGHT_GRAMS : STORE_MAX_LINE_QUANTITY;
}

export function storePurchaseProduct(product: StoreProductCard, cached: StoreProductCard | undefined, verifiedAvailability?: number | null) {
  return typeof verifiedAvailability === "number" && cached?.id === product.id ? cached : product;
}

function sameStoreSaleTerms(left: PurchaseSnapshot, right: PurchaseSnapshot) {
  return left.retail_price_vnd===right.retail_price_vnd&&left.sale_configuration_fingerprint===right.sale_configuration_fingerprint&&
    (left.sale_mode??"unit")===(right.sale_mode??"unit")&&(left.min_order_quantity??1)===(right.min_order_quantity??1);
}

export function sameStorePurchaseFields(left: PurchaseSnapshot, right: PurchaseSnapshot) {
  return left.available_quantity===right.available_quantity&&sameStoreSaleTerms(left,right);
}

export function hasUnverifiedStoreSaleChange(product: PurchaseSnapshot, cached: PurchaseSnapshot | undefined, verifiedAvailability: number | null | undefined) {
  return verifiedAvailability===undefined&&!!cached&&!sameStoreSaleTerms(cached,product);
}

export function storePurchaseBounds(product: ProductCapacity, verifiedAvailability?: number | null): StorePurchaseBounds {
  const minimum = product.min_order_quantity ?? 1;
  const available = verifiedAvailability === undefined ? product.available_quantity : verifiedAvailability;
  const maximum = available !== null && Number.isSafeInteger(available)
    ? Math.min(available, storeQuantityCap(product.sale_mode ?? "unit"))
    : 0;
  return {min: minimum, max: maximum >= minimum ? maximum : 0};
}

export function isStorePurchaseQuantity(quantity: number, {min, max}: StorePurchaseBounds): boolean {
  return Number.isSafeInteger(quantity) && quantity >= min && quantity <= max;
}

/** The nearest quantity the bounds allow; the bounds must allow some (`max >= min`). */
export function clampStorePurchaseQuantity(quantity: number, {min, max}: StorePurchaseBounds): number {
  return Math.min(Math.max(quantity, min), max);
}

export function storeAdditionBounds({min,max}:StorePurchaseBounds,inCart:number):StorePurchaseBounds {
  return {min:Math.max(1,min-inCart),max:Math.max(0,max-inCart)};
}
