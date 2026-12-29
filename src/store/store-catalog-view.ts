// What the Store list shows for the applied query: category items, applied filters and the
// unapplied filter draft.
import { STORE_COPY } from "@/data/store-copy";
import { money } from "@/lib/format";
import { PRICE_RANGE_MAX } from "@/lib/price-range";
import type { Locale } from "@/types";
import type { CategoryItem } from "@/ui/commerce/store/CategoryTree";
import type { PriceBound } from "@/ui/commerce/store/StoreFilters";
import type { StoreCategory } from "./store-model";
import type { StoreQuery } from "./store-request";

/** The id of the "all products" row of the category tree. */
export const ALL_CATEGORIES_ID = "";

/** Categories as a tree under the "all products" row, ordered like the catalog. */
export function storeCategoryItems(categories: StoreCategory[], allLabel: string): CategoryItem[] {
  const nodes = new Map(
    categories.map((category) => [category.id, { category, children: [] as StoreCategory[] }]),
  );
  const roots: StoreCategory[] = [];
  for (const { category } of nodes.values()) {
    const parent = category.parent_id ? nodes.get(category.parent_id) : undefined;
    (parent ? parent.children : roots).push(category);
  }
  const items = (list: StoreCategory[]): CategoryItem[] =>
    [...list]
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((category) => {
        const children = items(nodes.get(category.id)!.children);
        return {
          id: category.id,
          label: category.name,
          ...(children.length ? { children } : {}),
        };
      });
  return [{ id: ALL_CATEGORIES_ID, label: allLabel }, ...items(roots)];
}

/** The price range being typed; only Apply sends it. CSA is sent as soon as it is ticked. */
export type StoreFilterDraft = { priceMin: PriceBound; priceMax: PriceBound };

/** The draft that matches the applied query; open price ends show the ends of the range. */
export function storeFilterDraft(query: StoreQuery): StoreFilterDraft {
  return {
    priceMin: query.priceMin ?? 0,
    priceMax: query.priceMax ?? PRICE_RANGE_MAX,
  };
}

/** Why the draft cannot be applied, or undefined. */
export function storeFilterDraftError(draft: StoreFilterDraft, locale: Locale) {
  const { priceMin, priceMax } = draft;
  return priceMin !== "" && priceMax !== "" && priceMin > priceMax
    ? STORE_COPY[locale].priceRangeError
    : undefined;
}

/** The query change that applies a valid draft; the ends of the range are no bound. */
export function storeFilterDraftQuery(
  draft: StoreFilterDraft,
): Pick<StoreQuery, "priceMin" | "priceMax"> {
  const { priceMin, priceMax } = draft;
  return {
    priceMin: priceMin === "" || priceMin === 0 ? undefined : priceMin,
    priceMax: priceMax === "" || priceMax >= PRICE_RANGE_MAX ? undefined : priceMax,
  };
}

export type StoreAppliedFilter = { id: "price" | "csa"; label: string; removeLabel: string };

/** The applied price and CSA filters, as removable chips. */
export function storeAppliedFilters(query: StoreQuery, locale: Locale): StoreAppliedFilter[] {
  const copy = STORE_COPY[locale];
  const { priceMin, priceMax } = query;
  const chip = (id: StoreAppliedFilter["id"], label: string): StoreAppliedFilter => ({
    id,
    label,
    // The chip's accessible name replaces its text, so it repeats the value.
    removeLabel: copy.removeFilter.replace("{label}", label),
  });
  const price =
    priceMin !== undefined && priceMax !== undefined
      ? copy.priceChip
          .replace("{min}", priceMin.toLocaleString("vi-VN"))
          .replace("{max}", money(priceMax))
      : priceMin !== undefined
        ? copy.priceChipFrom.replace("{min}", money(priceMin))
        : priceMax !== undefined
          ? copy.priceChipTo.replace("{max}", money(priceMax))
          : undefined;
  return [
    ...(price ? [chip("price", price)] : []),
    ...(query.csaEligible ? [chip("csa", copy.csaChip)] : []),
  ];
}
