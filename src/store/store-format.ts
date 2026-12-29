import {STORE_COPY} from "@/data/store-copy";
import {GRAMS_PER_KG} from "./store-quantity";
import type {StorePurchaseBounds} from "./store-limits";
import type {StoreCsaQuotaGroup,StoreLocale} from "@/store/store-model";

export function formatUnitSize(value:string):string{
 const [integer,fraction]=value.split(".");
 if(fraction===undefined)return value;
 const compactFraction=fraction.replace(/0+$/,"");
 return compactFraction?`${integer}.${compactFraction}`:integer;
}

export function formatCsaQuotaBadge(group:StoreCsaQuotaGroup,locale:StoreLocale):string{
 const points=locale==="vi"?"điểm":group.cost===1?"point":"points";
 return `CSA – ${group.name} – ${group.cost} ${points}`;
}

const kgFormat = {
  vi: new Intl.NumberFormat("vi-VN", {useGrouping: false, maximumFractionDigits: 3}),
  en: new Intl.NumberFormat("en", {useGrouping: false, maximumFractionDigits: 3}),
};

export function formatStoreWeightInput(grams: number, locale: StoreLocale) {
  return kgFormat[locale].format(grams / GRAMS_PER_KG);
}

export function formatStoreWeightKg(grams: number, locale: StoreLocale) {
  return `${formatStoreWeightInput(grams, locale)} kg`;
}

export function formatStorePurchaseWeight(grams: number, locale: StoreLocale) {
  return grams < GRAMS_PER_KG ? `${grams} g` : formatStoreWeightKg(grams, locale);
}

export function storeWeightAvailability(bounds: StorePurchaseBounds, available: number, locale: StoreLocale) {
  const copy=STORE_COPY[locale];
  if(available===0)return copy.outOfStock;
  if(bounds.max===0)return copy.weightBelowMinimum.replace("{min}",formatStorePurchaseWeight(bounds.min,locale));
  return copy.weightRange
    .replace("{min}",formatStoreWeightInput(bounds.min,locale))
    .replace("{max}",formatStoreWeightInput(bounds.max,locale));
}

export function storeWeightQuantityError(quantity: number, bounds: StorePurchaseBounds, locale: StoreLocale) {
  const copy=STORE_COPY[locale];
  if(quantity<bounds.min)return copy.weightTooLow.replace("{min}",formatStorePurchaseWeight(bounds.min,locale));
  if(quantity>bounds.max)return copy.weightReduce
    .replace("{quantity}",formatStoreWeightKg(quantity,locale))
    .replace("{max}",formatStorePurchaseWeight(bounds.max,locale));
  return "";
}
