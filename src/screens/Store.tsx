"use client";

// The Store list (Figma Store / Default 33:1390 Wide, 33:1573 Narrow): wires the catalog and the
// cart onto the `src/ui` Store pieces. The URL owns the applied query; this screen owns drafts.
import { Button, Group, Select, Stack, TextInput } from "@mantine/core";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { STORE_COPY } from "@/data/store-copy";
import { useNFV } from "@/state/NFVContext";
import type { StoreCartLine } from "@/store/cart-checkout";
import {
  ALL_CATEGORIES_ID,
  storeAppliedFilters,
  storeCategoryItems,
  storeFilterDraft,
  storeFilterDraftError,
  storeFilterDraftQuery,
  type StoreFilterDraft,
} from "@/store/store-catalog-view";
import type { StoreProductCard } from "@/store/store-model";
import { storeProductCardView } from "@/store/store-product-card";
import type { StoreQuery, StoreSort } from "@/store/store-request";
import { useDeferredCommit } from "@/store/useDeferredCommit";
import { useStoreCatalog } from "@/store/useStoreCatalog";
import { useStoreSearch } from "@/store/useStoreSearch";
import type { Locale } from "@/types";
import { AppliedFilters } from "@/ui/commerce/store/AppliedFilters";
import { CatalogFeedback } from "@/ui/commerce/store/CatalogFeedback";
import { CatalogMessage } from "@/ui/commerce/store/CatalogMessage";
import { CatalogResults } from "@/ui/commerce/store/CatalogResults";
import { CategoryTree } from "@/ui/commerce/store/CategoryTree";
import { ProductCard } from "@/ui/commerce/store/ProductCard";
import { ProductCardSkeleton } from "@/ui/commerce/store/ProductCardSkeleton";
import { ProductGrid } from "@/ui/commerce/store/ProductGrid";
import { SortOptions } from "@/ui/commerce/store/SortOptions";
import { StoreBanner } from "@/ui/commerce/store/StoreBanner";
import { StoreCatalogLayout } from "@/ui/commerce/store/StoreCatalogLayout";
import { StoreFilters } from "@/ui/commerce/store/StoreFilters";
import { BottomSheet } from "@/ui/shared/BottomSheet";
import { DataState } from "@/ui/shared/DataState";
import { AdjustmentsIcon, ChevronIcon, SearchIcon } from "@/ui/shared/icons";
import { PageContainer } from "@/ui/shared/PageContainer";

type Copy = (typeof STORE_COPY)[Locale];
type AddCart = ReturnType<typeof useNFV>["addCart"];

const SORTS: StoreSort[] = ["name", "price_asc", "price_desc"];
const SKELETONS = 10;
// Quick ticks of the CSA box send one request.
const CSA_DELAY_MS = 300;
const EVERYTHING: Partial<StoreQuery> = {
  search: undefined,
  categoryId: undefined,
  csaEligible: undefined,
  priceMin: undefined,
  priceMax: undefined,
  sort: "name",
};
const NO_PRICE: Partial<StoreQuery> = { priceMin: undefined, priceMax: undefined };
const NO_FILTERS: Partial<StoreQuery> = { ...NO_PRICE, csaEligible: undefined };

const sortLabel = (copy: Copy, sort: StoreSort) =>
  ({ name: copy.sortName, price_asc: copy.sortAsc, price_desc: copy.sortDesc })[sort];

/** One product of the list: the card view of its cart and stock state. */
export const StoreProduct = memo(function StoreProduct({
  product,
  cached,
  verifiedStock,
  cartEntry,
  locale,
  addCart,
}: {
  product: StoreProductCard;
  cached?: StoreProductCard;
  verifiedStock: number | null | undefined;
  cartEntry?: StoreCartLine;
  locale: Locale;
  addCart: AddCart;
}) {
  const copy = STORE_COPY[locale];
  const view = storeProductCardView({ product, cached, verifiedStock, cartEntry, locale });
  return (
    <ProductCard
      name={product.name}
      subtitle={view.subtitle}
      imageSrc={view.imageSrc}
      priceText={view.priceText}
      unitText={view.unitText}
      csaText={view.csaText}
      state={view.state}
      labels={{ add: copy.addToCart, added: copy.added, unavailable: view.unavailableText ?? "" }}
      href={`/store/${product.slug}/${locale}`}
      onAdd={() => addCart(product, view.addQuantity, { openCart: false })}
    />
  );
});

/** The search field; `useStoreSearch` owns its text, commits and IME handling. */
function StoreSearch({ copy, search }: { copy: Copy; search: ReturnType<typeof useStoreSearch> }) {
  return (
    <TextInput
      flex={1}
      value={search.value}
      onChange={(event) => search.onChange(event.currentTarget.value)}
      onCompositionStart={search.onCompositionStart}
      onCompositionEnd={search.onCompositionEnd}
      leftSection={<SearchIcon />}
      placeholder={copy.search}
      aria-label={copy.searchLabel}
      maxLength={100}
    />
  );
}

export function Store() {
  const { ui, data, storeAvailability, addCart, cacheStoreProducts } = useNFV();
  const locale = ui.locale;
  const copy = STORE_COPY[locale];
  const catalog = useStoreCatalog(locale);
  const { query, setQuery, hasMore, loadingMore, moreError, loadMore } = catalog;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusResults = useCallback(() => titleRef.current?.focus(), []);

  // Sheets and drafts.
  const [sheet, setSheet] = useState<"categories" | "filters" | "sort" | null>(null);
  const closeSheet = () => setSheet(null);
  const [sortDraft, setSortDraft] = useState<StoreSort>(query.sort);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  // One price draft for the sidebar and the sheet. It is dropped as soon as the applied price
  // changes (Apply, Reset, a chip, history back); any other change keeps it.
  const appliedKey = JSON.stringify(storeFilterDraftQuery(storeFilterDraft(query)));
  const [draftState, setDraftState] = useState<{ key: string; draft: StoreFilterDraft } | null>(
    null,
  );
  if (draftState && draftState.key !== appliedKey) setDraftState(null);
  const draft = draftState?.key === appliedKey ? draftState.draft : storeFilterDraft(query);
  const setDraft = (change: Partial<StoreFilterDraft>) =>
    setDraftState({ key: appliedKey, draft: { ...draft, ...change } });
  const draftError = storeFilterDraftError(draft, locale);
  // CSA applies as soon as it is ticked; Apply is only for the price.
  const [csaOnly, setCsaOnly] = useDeferredCommit(
    Boolean(query.csaEligible),
    (value) => setQuery({ csaEligible: value || undefined, page: 1 }),
    { delayMs: CSA_DELAY_MS },
  );

  // Infinite loading: the target under the grid asks for the next page a screen ahead.
  const loadMoreTarget = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const target = loadMoreTarget.current;
    if (!target || !hasMore || loadingMore || moreError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: `0px 0px ${window.innerHeight}px 0px` },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, moreError, loadMore]);

  // Each new batch refreshes the cart's product snapshots once.
  const cachedBatch = useRef<StoreProductCard[] | null>(null);
  useEffect(() => {
    if (catalog.state === "ready" && cachedBatch.current !== catalog.batch) {
      cachedBatch.current = catalog.batch;
      if (catalog.batch.length) cacheStoreProducts(catalog.batch);
    }
  }, [cacheStoreProducts, catalog.batch, catalog.state]);

  const currentSearch = query.search ?? "";
  const searchField = useStoreSearch(currentSearch, (value) =>
    setQuery({ search: value || undefined, page: 1 }),
  );

  const categoryItems = useMemo(
    () => storeCategoryItems(catalog.categories, copy.allProducts),
    [catalog.categories, copy.allProducts],
  );
  // Branches start open; the reader closes the ones they do not need.
  const expandedIds = useMemo(() => {
    const ids: string[] = [];
    const walk = (items: typeof categoryItems) =>
      items.forEach((item) => {
        if (item.children?.length && !collapsed.includes(item.id)) ids.push(item.id);
        if (item.children) walk(item.children);
      });
    walk(categoryItems);
    return ids;
  }, [categoryItems, collapsed]);
  const selectedCategory = catalog.categories.find((category) => category.id === query.categoryId);

  const applied = storeAppliedFilters(query, locale);
  const hasFilters = Boolean(currentSearch || query.categoryId || applied.length);
  const emptyCatalog = catalog.meta.total === 0 && !hasFilters;

  const applyDraft = () => {
    if (draftError) return;
    setQuery({ ...storeFilterDraftQuery(draft), page: 1 });
    closeSheet();
  };
  // Closing the sheet without Apply drops the unapplied draft, like the sort sheet.
  const closeFilterSheet = () => {
    setDraftState(null);
    closeSheet();
  };
  // Reset, like Apply, is for the price only; CSA stays as it is.
  const resetDraft = () => {
    setDraftState(null);
    setQuery({ ...NO_PRICE, page: 1 });
    closeSheet();
  };
  const removeFilter = (id: string) => {
    setQuery({
      ...(id === "price" ? NO_PRICE : { csaEligible: undefined }),
      page: 1,
    });
    // The chip row goes with its last chip; the focus would fall to the page.
    if (applied.length === 1) focusResults();
  };
  // Clearing also drops a CSA tick or a search still waiting to be sent, so it cannot come back.
  const clearFilters = () => {
    setCsaOnly(false);
    setQuery({ ...NO_FILTERS, page: 1 });
    focusResults();
  };
  const clearEverything = () => {
    setCsaOnly(false);
    searchField.onChange("");
    setQuery({ ...EVERYTHING, page: 1 });
    focusResults();
  };
  const selectCategory = (id: string) => {
    setQuery({ categoryId: id === ALL_CATEGORIES_ID ? undefined : id, page: 1 });
    closeSheet();
  };
  const toggleCategory = (id: string) =>
    setCollapsed((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
  const openSort = () => {
    setSortDraft(query.sort);
    setSheet("sort");
  };
  const commitSort = (value: string) => {
    setQuery({ sort: value as StoreSort, page: 1 });
    closeSheet();
  };
  const showResults = () => {
    titleRef.current?.scrollIntoView({ block: "start" });
    titleRef.current?.focus({ preventScroll: true });
  };

  const categories = (framed: boolean) =>
    catalog.categoryState === "loading" ? (
      <DataState state="loadingInline" title={copy.loadingCategories} />
    ) : catalog.categoryState === "error" ? (
      <DataState
        state="errorInline"
        title={copy.categoriesError}
        description={copy.errorBody}
        actionLabel={copy.retry}
        onAction={catalog.retryCategories}
      />
    ) : (
      <CategoryTree
        framed={framed}
        title={copy.categories}
        items={categoryItems}
        selectedId={query.categoryId ?? ALL_CATEGORIES_ID}
        expandedIds={expandedIds}
        toggleLabel={(label) => copy.toggleCategory.replace("{label}", label)}
        onSelect={selectCategory}
        onToggle={toggleCategory}
      />
    );
  const filters = (actions: "inline" | "none") => (
    <StoreFilters
      priceMin={draft.priceMin}
      priceMax={draft.priceMax}
      csaOnly={csaOnly}
      error={draftError}
      labels={{
        title: copy.filter,
        csaOnly: copy.csa,
        price: copy.price,
        from: copy.priceFrom,
        to: copy.priceTo,
        reset: copy.reset,
        apply: copy.apply,
      }}
      actions={actions}
      onPriceChange={(priceMin, priceMax) => setDraft({ priceMin, priceMax })}
      onCsaChange={setCsaOnly}
      onApply={applyDraft}
      onReset={resetDraft}
    />
  );
  const search = <StoreSearch copy={copy} search={searchField} />;

  const firstLoad = !catalog.keepProducts && catalog.state === "loading";
  const failed = !catalog.keepProducts && catalog.state === "error";
  const results = firstLoad ? (
    <ProductGrid>
      {Array.from({ length: SKELETONS }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </ProductGrid>
  ) : failed ? (
    <CatalogMessage
      state="error"
      title={copy.error}
      description={copy.errorBody}
      actionLabel={copy.retry}
      onAction={catalog.retryProducts}
    />
  ) : catalog.products.length ? (
    <>
      {catalog.keepProducts && catalog.state === "error" ? (
        <CatalogFeedback
          at="top"
          message={copy.updateError}
          retryLabel={copy.retry}
          onRetry={catalog.retryProducts}
        />
      ) : null}
      <ProductGrid busy={catalog.keepProducts && catalog.state === "loading"}>
        {catalog.products.map((product) => (
          <StoreProduct
            key={product.id}
            product={product}
            cached={data.storeProducts[product.id]}
            verifiedStock={storeAvailability[product.id]}
            cartEntry={ui.cart[product.id]}
            locale={locale}
            addCart={addCart}
          />
        ))}
      </ProductGrid>
      <div ref={loadMoreTarget}>
        {loadingMore ? <CatalogFeedback at="end" loadingLabel={copy.loadingMore} /> : null}
        {moreError ? (
          <CatalogFeedback
            at="end"
            message={copy.moreError}
            retryLabel={copy.retry}
            onRetry={() => void loadMore()}
          />
        ) : null}
      </div>
    </>
  ) : emptyCatalog ? (
    <CatalogMessage state="empty" title={copy.empty} description={copy.emptyBody} />
  ) : (
    <CatalogMessage
      state="emptySearch"
      title={copy.noResult}
      description={copy.noResultBody}
      actionLabel={copy.clear}
      onAction={clearEverything}
    />
  );

  return (
    <PageContainer spacing="page">
      <StoreCatalogLayout
        banner={
          <StoreBanner
            titleAs="h1"
            title={copy.title}
            description={copy.intro}
            narrow={{ title: copy.titleShort, description: copy.introShort }}
            ctaLabel={copy.shopNow}
            onCta={showResults}
            imageSrc="/images/store-banner.webp"
            imageAlt={copy.welcomeImageAlt}
          />
        }
        sidebar={
          <>
            {/* Above the category tree, which is open and long, so the filters stay in view. */}
            {filters("inline")}
            {categories(true)}
          </>
        }
        toolbar={
          <>
            {search}
            <Select
              w={260}
              aria-label={copy.sort}
              rightSection={<ChevronIcon direction="down" />}
              rightSectionPointerEvents="none"
              data={SORTS.map((value) => ({
                value,
                label: copy.sortValue.replace("{label}", sortLabel(copy, value)),
              }))}
              value={query.sort}
              allowDeselect={false}
              onChange={(value) => {
                if (value) setQuery({ sort: value as StoreSort, page: 1 });
              }}
            />
          </>
        }
        controls={
          <Stack gap="lg">
            {search}
            <Group grow gap="sm">
              <Button
                variant="default"
                justify="space-between"
                rightSection={<ChevronIcon direction="down" />}
                aria-haspopup="dialog"
                aria-expanded={sheet === "categories"}
                onClick={() => setSheet("categories")}
              >
                {copy.categories}
              </Button>
              <Button
                variant="default"
                justify="space-between"
                leftSection={<AdjustmentsIcon />}
                rightSection={<ChevronIcon direction="down" />}
                aria-haspopup="dialog"
                aria-expanded={sheet === "filters"}
                onClick={() => setSheet("filters")}
              >
                {applied.length
                  ? copy.filterCount.replace("{count}", String(applied.length))
                  : copy.filter}
              </Button>
            </Group>
          </Stack>
        }
      >
        <CatalogResults
          title={selectedCategory?.name ?? copy.allProducts}
          titleRef={titleRef}
          // Figma: "Đang tải…" first, a dash when nothing loaded, else the count kept while
          // a sort or filter loads or fails.
          countText={
            firstLoad ? copy.loading : failed ? "—" : `${catalog.meta.total} ${copy.results}`
          }
          progressText={
            catalog.keepProducts && catalog.state === "loading" ? copy.sorting : undefined
          }
          sort={{
            label: copy.sortValue.replace("{label}", sortLabel(copy, query.sort)),
            expanded: sheet === "sort",
            onOpen: openSort,
          }}
        >
          <AppliedFilters
            items={applied}
            clearLabel={copy.clearApplied}
            onRemove={removeFilter}
            onClear={clearFilters}
          />
          {results}
        </CatalogResults>
      </StoreCatalogLayout>

      <BottomSheet
        opened={sheet === "categories"}
        title={copy.categories}
        closeLabel={copy.closeCategories}
        onClose={closeSheet}
      >
        {categories(false)}
      </BottomSheet>
      <BottomSheet
        opened={sheet === "filters"}
        title={copy.filterTitle}
        closeLabel={copy.closeFilter}
        onClose={closeFilterSheet}
        footer={
          <Group grow gap="sm">
            <Button variant="outline" onClick={resetDraft}>
              {copy.reset}
            </Button>
            <Button disabled={Boolean(draftError)} onClick={applyDraft}>
              {copy.apply}
            </Button>
          </Group>
        }
      >
        {filters("none")}
      </BottomSheet>
      <BottomSheet
        opened={sheet === "sort"}
        title={copy.sort}
        closeLabel={copy.closeSort}
        onClose={closeSheet}
      >
        <SortOptions
          options={SORTS.map((value) => ({ value, label: sortLabel(copy, value) }))}
          value={sortDraft}
          label={copy.sort}
          onChange={(value) => setSortDraft(value as StoreSort)}
          onCommit={commitSort}
        />
      </BottomSheet>
    </PageContainer>
  );
}
