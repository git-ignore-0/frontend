"use client";

import { Button, Group, Select, Stack, TextInput } from "@mantine/core";
import { useState, type ReactNode } from "react";
import { money } from "@/lib/format";
import { PRICE_RANGE_MAX } from "@/lib/price-range";
import { AppliedFilters, type AppliedFiltersProps } from "../../commerce/store/AppliedFilters";
import { CatalogFeedback } from "../../commerce/store/CatalogFeedback";
import { CatalogMessage } from "../../commerce/store/CatalogMessage";
import { CatalogResults } from "../../commerce/store/CatalogResults";
import { CategoryTree, type CategoryItem } from "../../commerce/store/CategoryTree";
import { ProductCard, type ProductCardProps } from "../../commerce/store/ProductCard";
import { ProductCardSkeleton } from "../../commerce/store/ProductCardSkeleton";
import { ProductGallery } from "../../commerce/store/ProductGallery";
import { ProductDetailLayout } from "../../commerce/store/ProductDetailLayout";
import { ProductGrid } from "../../commerce/store/ProductGrid";
import { ProductPurchase, type ProductPurchaseProps } from "../../commerce/store/ProductPurchase";
import { SortOptions } from "../../commerce/store/SortOptions";
import { StoreBanner } from "../../commerce/store/StoreBanner";
import { StoreCatalogLayout } from "../../commerce/store/StoreCatalogLayout";
import { StoreFilters, type PriceBound } from "../../commerce/store/StoreFilters";
import { QuantitySelector } from "../../commerce/cart/QuantitySelector";
import { WeightInput } from "../../commerce/cart/WeightInput";
import { BottomSheet } from "../../shared/BottomSheet";
import { AdjustmentsIcon, ChevronIcon } from "../../shared/icons";
import { PageContainer } from "../../shared/PageContainer";
import { RichText } from "../../shared/RichText";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./StorePreview.module.css";

const LABELS = {
  title: "Bộ lọc",
  csaOnly: "Chỉ hiện sản phẩm CSA",
  price: "Khoảng giá (₫)",
  from: "Từ",
  to: "Đến",
  reset: "Đặt lại",
  apply: "Áp dụng",
};

// Stands in for the screen, which owns the values and validates the range.
function Filters({ min = 0, max = PRICE_RANGE_MAX }: { min?: number; max?: number }) {
  const [price, setPrice] = useState<[PriceBound, PriceBound]>([min, max]);
  const [csaOnly, setCsaOnly] = useState(false);
  const invalid = price[0] !== "" && price[1] !== "" && price[0] > price[1];
  return (
    <StoreFilters
      priceMin={price[0]}
      priceMax={price[1]}
      csaOnly={csaOnly}
      error={invalid ? "Giá tối đa phải ≥ giá tối thiểu" : undefined}
      labels={LABELS}
      onPriceChange={(nextMin, nextMax) => setPrice([nextMin, nextMax])}
      onCsaChange={setCsaOnly}
      onApply={() => {}}
      onReset={() => setPrice([0, PRICE_RANGE_MAX])}
    />
  );
}

function Banner({ title, description }: { title: string; description: string }) {
  return (
    <StoreBanner
      title={title}
      description={description}
      ctaLabel="Mua ngay"
      onCta={() => {}}
      imageSrc="/ui-preview/store-banner.jpg"
    />
  );
}

const CATEGORIES: CategoryItem[] = [
  { id: "all", label: "Tất cả sản phẩm" },
  {
    id: "vegetables",
    label: "Rau củ",
    children: [
      { id: "leafy", label: "Rau ăn lá" },
      { id: "fruiting", label: "Rau củ quả" },
    ],
  },
  { id: "fruit", label: "Trái cây", children: [{ id: "seasonal", label: "Trái cây theo mùa" }] },
  { id: "other", label: "Thực phẩm khác", children: [{ id: "dry", label: "Đồ khô" }] },
];

function Categories({ selected, framed }: { selected: string; framed?: boolean }) {
  const [selectedId, setSelectedId] = useState(selected);
  const [expandedIds, setExpandedIds] = useState(["vegetables"]);
  return (
    <CategoryTree
      framed={framed}
      title="Danh mục"
      items={CATEGORIES}
      selectedId={selectedId}
      expandedIds={expandedIds}
      toggleLabel={(label) => `Mở hoặc đóng ${label}`}
      onSelect={setSelectedId}
      onToggle={(id) =>
        setExpandedIds((ids) =>
          ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
        )
      }
    />
  );
}

type CardExample = Pick<
  ProductCardProps,
  "name" | "subtitle" | "priceText" | "unitText" | "csaText" | "state" | "imageSrc"
> & { variant: string };

const GREENS = {
  name: "Cải xanh",
  subtitle: "Rau ăn lá tươi từ nông trại",
  priceText: "20.000đ",
  unitText: "/ 500 g",
  csaText: "1 điểm · Rau củ",
};

const CARDS: CardExample[] = [
  { variant: "Unit", ...GREENS, state: "available" },
  {
    variant: "Weight",
    name: "Cà chua",
    subtitle: "Cà chua chín tự nhiên",
    priceText: "35.000đ",
    unitText: "/ kg",
    state: "available",
  },
  {
    variant: "Unavailable",
    name: "Trứng gà",
    subtitle: "Trứng gà thả vườn",
    priceText: "40.000đ",
    unitText: "/ 10 quả",
    state: "unavailable",
  },
  {
    variant: "UnitNonCsa",
    name: "Gạo lứt hữu cơ",
    priceText: "65.000đ",
    unitText: "/ 1 kg",
    state: "available",
  },
  {
    variant: "UnavailableCsa",
    name: "Cải bó xôi hữu cơ theo mùa",
    subtitle: "Rau ăn lá theo mùa",
    priceText: "25.000đ",
    unitText: "/ 500 g",
    csaText: "1 điểm · Rau củ quả theo mùa",
    state: "unavailable",
  },
  {
    variant: "WeightUnavailable",
    name: "Bí đỏ hồ lô",
    priceText: "30.000đ",
    unitText: "/ kg",
    state: "unavailable",
  },
  { variant: "Đã thêm", ...GREENS, state: "added" },
  { variant: "Có ảnh", ...GREENS, state: "available", imageSrc: "/ui-preview/gallery-1.jpg" },
];

// Stands in for the cart: adding switches the card to `added`.
function Card({ variant, state, ...product }: Omit<CardExample, "variant"> & { variant?: string }) {
  const [current, setCurrent] = useState(state);
  return (
    <div>
      {variant && <span className={classes.caption}>{variant}</span>}
      <ProductCard
        {...product}
        state={current}
        labels={{
          add: "Thêm vào giỏ",
          added: "Đã thêm vào giỏ",
          unavailable: "Hết hàng",
          imagePlaceholder: "Ảnh sản phẩm",
        }}
        href="#"
        onAdd={() => setCurrent("added")}
      />
    </div>
  );
}

const PHOTOS = [1, 2, 3, 4, 5].map((number) => ({
  src: `/ui-preview/gallery-${number}.jpg`,
  alt: `Cải xanh, ảnh ${number}`,
}));
const SINGLE_PHOTO = [{ src: "/ui-preview/gallery-single.jpg", alt: "Cà chua" }];

function Galleries() {
  const label = (position: number, total: number) => `Xem ảnh ${position} trên ${total}`;
  return (
    <>
      <ProductGallery images={PHOTOS} thumbnailLabel={label} />
      <ProductGallery images={SINGLE_PHOTO} thumbnailLabel={label} />
    </>
  );
}

const PURCHASE_LABELS = {
  control: "Số lượng",
  add: "Thêm vào giỏ hàng",
  lineAmount: "Tiền hàng",
  suppliers: "Nông trại cung cấp",
};

/** A unit product, or a weight product whose draft is over its bound. */
function PurchaseSample({ weight }: { weight?: boolean }) {
  const [quantity, setQuantity] = useState(2);
  const [kg, setKg] = useState("3");
  const id = weight ? "preview-weight-bound" : "preview-unit-bound";
  const shared: Omit<ProductPurchaseProps, "control" | "boundText" | "boundTone" | "canAdd"> = {
    title: weight ? "Cá rô đồng" : "Cải xanh",
    titleAs: "h2",
    badge: weight ? undefined : "CSA – Rau củ – 1 điểm",
    subtitle: "Canh tác tự nhiên",
    priceText: weight ? "35.000đ" : "20.000đ",
    unitText: weight ? "/ kg" : "/ 500 g",
    shortDescription: "Thu hoạch buổi sáng, giao trong ngày.",
    onAdd: () => {},
    boundId: id,
    lineAmountText: weight ? "—" : money(quantity * 20_000),
    suppliers: weight
      ? []
      : [
          {
            id: "a",
            prefix: "Trồng bởi",
            name: "Nông trại Ba Vì",
            location: "Hà Nội",
            href: "#store",
          },
        ],
    labels: weight ? { ...PURCHASE_LABELS, control: "Khối lượng" } : PURCHASE_LABELS,
  };
  return weight ? (
    <ProductPurchase
      {...shared}
      control={
        <WeightInput
          value={kg}
          unitLabel="kg"
          label="Khối lượng"
          decimalSeparator=","
          invalid
          describedBy={id}
          onChange={setKg}
        />
      }
      canAdd={false}
      boundText="Bạn chọn 3 kg. Hiện có thể đặt tối đa 2 kg."
      boundTone="error"
    />
  ) : (
    <ProductPurchase
      {...shared}
      control={
        <QuantitySelector
          value={quantity}
          min={1}
          max={5}
          labels={{ decrease: "Giảm số lượng", increase: "Tăng số lượng" }}
          describedBy={id}
          onChange={setQuantity}
        />
      }
      canAdd
      boundText="Tối đa 5 phần"
      boundTone="muted"
    />
  );
}

function ProductDetailSample({ weight }: { weight?: boolean }) {
  return (
    <ProductDetailLayout
      breadcrumbLabel="Đường dẫn điều hướng"
      breadcrumb={[
        { id: "store", label: "Cửa hàng", href: "#store" },
        { id: "category", label: "Rau ăn lá", href: "#category" },
      ]}
      current={weight ? "Cá rô đồng" : "Cải xanh"}
      gallery={
        <ProductGallery
          images={weight ? SINGLE_PHOTO : PHOTOS}
          thumbnailLabel={(position, total) => `Xem ảnh ${position} trên ${total}`}
        />
      }
      purchase={<PurchaseSample weight={weight} />}
      description={{
        title: "Thông tin sản phẩm",
        content: <RichText text="Rau trồng không hoá chất, tưới nước giếng khoan." />,
      }}
    />
  );
}

const SORTS = [
  { value: "name", label: "Tên A–Z" },
  { value: "price_asc", label: "Giá tăng dần" },
  { value: "price_desc", label: "Giá giảm dần" },
];

const sortName = (value: string) => SORTS.find((sort) => sort.value === value)?.label;

function SortSample({ onCommit }: { onCommit?: (value: string) => void }) {
  const [value, setValue] = useState("name");
  const [committed, setCommitted] = useState<string>();
  return (
    <>
      <SortOptions
        options={SORTS}
        value={value}
        label="Sắp xếp"
        onChange={setValue}
        onCommit={(next) => {
          setCommitted(next);
          onCommit?.(next);
        }}
      />
      {committed && <span className={classes.caption}>Đã chọn: {sortName(committed)}</span>}
    </>
  );
}

function SheetSample() {
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <div className={classes.narrow}>
      <Button variant="default" onClick={() => setOpened(true)}>
        Mở sheet mẫu
      </Button>
      <BottomSheet
        opened={opened}
        title="Sắp xếp"
        closeLabel="Đóng sắp xếp"
        onClose={close}
        footer={
          <Button fullWidth variant="outline" onClick={close}>
            Đóng
          </Button>
        }
      >
        <SortSample onCommit={close} />
      </BottomSheet>
    </div>
  );
}

const APPLIED: AppliedFiltersProps["items"] = [
  { id: "price", label: "15.000 – 80.000đ", removeLabel: "Bỏ lọc giá" },
  { id: "csa", label: "CSA", removeLabel: "Bỏ lọc CSA" },
];

function Applied() {
  const [items, setItems] = useState(APPLIED);
  return (
    <>
      <AppliedFilters
        items={items}
        clearLabel="Xóa lọc"
        onRemove={(id) => setItems((all) => all.filter((item) => item.id !== id))}
        onClear={() => setItems([])}
      />
      {items.length < APPLIED.length && (
        <Button variant="subtle" size="compact" onClick={() => setItems(APPLIED)}>
          Khôi phục mẫu
        </Button>
      )}
    </>
  );
}

// The pieces as the Store list puts them together; the width of the frame picks the layout.
function Catalog() {
  const search = <TextInput flex={1} aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm" />;
  const trigger = (label: string, icon?: ReactNode) => (
    <Button
      variant="default"
      justify="space-between"
      leftSection={icon}
      rightSection={<ChevronIcon direction="down" />}
    >
      {label}
    </Button>
  );
  return (
    <PageContainer spacing="page">
      <StoreCatalogLayout
        banner={
          <StoreBanner
            titleAs="h2"
            title="Nông sản tươi từ nông trại"
            description="Chọn nông sản tự nhiên cho bữa ăn mỗi ngày."
            ctaLabel="Mua ngay"
            onCta={() => {}}
            imageSrc="/ui-preview/store-banner.jpg"
          />
        }
        sidebar={
          <>
            <Categories selected="all" />
            <Filters />
          </>
        }
        toolbar={
          <>
            {search}
            <Select
              w={260}
              aria-label="Sắp xếp"
              data={SORTS}
              defaultValue="name"
              rightSection={<ChevronIcon direction="down" />}
              rightSectionPointerEvents="none"
            />
          </>
        }
        controls={
          <Stack gap="lg">
            {search}
            <Group grow gap="sm">
              {trigger("Danh mục")}
              {trigger("Bộ lọc (2)", <AdjustmentsIcon />)}
            </Group>
          </Stack>
        }
      >
        <CatalogResults
          title="Kết quả mẫu"
          countText="7 sản phẩm"
          sort={{ label: "Sắp xếp: Tên A–Z", expanded: false, onOpen: () => {} }}
        >
          <Applied />
          <ProductGrid>
            {CARDS.slice(0, 6).map(({ variant, ...card }) => (
              <Card key={variant} {...card} />
            ))}
            <ProductCardSkeleton />
          </ProductGrid>
        </CatalogResults>
      </StoreCatalogLayout>
    </PageContainer>
  );
}

export function StorePreview() {
  return (
    <>
      <PreviewFrame title="StoreBanner" figmaNode="110:5440" width="wide">
        <div className={classes.banner}>
          <Banner
            title="Nông sản tươi từ nông trại"
            description="Chọn nông sản tự nhiên cho bữa ăn mỗi ngày."
          />
        </div>
      </PreviewFrame>

      <PreviewFrame title="StoreBanner · Mobile" figmaNode="110:5440" width="narrow">
        <div className={classes.narrow}>
          <Banner title="Nông sản tự nhiên" description="Tươi ngon theo mùa." />
        </div>
      </PreviewFrame>

      <PreviewFrame title="StoreFilters" figmaNode="45:2104" width={840}>
        <div className={classes.row}>
          <div>
            <span className={classes.caption}>Default</span>
            <Filters />
          </div>
          <div>
            <span className={classes.caption}>PriceSelected</span>
            <Filters min={15_000} max={80_000} />
          </div>
          <div>
            <span className={classes.caption}>InvalidRange</span>
            <Filters min={80_000} max={15_000} />
          </div>
        </div>
      </PreviewFrame>

      <PreviewFrame title="StoreFilters · Mobile" figmaNode="45:2104" width="narrow">
        <div className={classes.sheet}>
          <Filters />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CategoryTree" figmaNode="8:430" width={560}>
        <div className={classes.row}>
          <Categories selected="all" />
          <Categories selected="leafy" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CategoryTree · framed={false}" figmaNode="102:5093" width="narrow">
        <div className={classes.sheet}>
          <Categories selected="leafy" framed={false} />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CategoryTree · Narrow" figmaNode="8:430" width="narrow">
        <div className={classes.narrow}>
          <Categories selected="all" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductCard" figmaNode="7:88 · 102:5420" width={1064}>
        <div className={classes.grid}>
          {CARDS.map((card) => (
            <Card key={card.variant} {...card} />
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductCard · Narrow" figmaNode="7:88 · 102:5420" width="narrow">
        <div className={classes.narrowGrid}>
          {CARDS.map((card) => (
            <Card key={card.variant} {...card} />
          ))}
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductCardSkeleton" figmaNode="33:1390" width={240}>
        <div className={classes.narrow}>
          <ProductCardSkeleton />
        </div>
      </PreviewFrame>

      <PreviewFrame title="BottomSheet" figmaNode="102:5093" width="narrow">
        <SheetSample />
      </PreviewFrame>

      <PreviewFrame title="SortOptions" figmaNode="102:5221" width="narrow">
        <div className={classes.sheet}>
          <SortSample />
        </div>
      </PreviewFrame>

      <PreviewFrame title="AppliedFilters" figmaNode="101:4278" width="narrow">
        <div className={classes.narrow}>
          <Applied />
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductGrid · busy" figmaNode="101:4471" width={1064}>
        <ProductGrid busy>
          {CARDS.slice(0, 5).map(({ variant, ...card }) => (
            <Card key={variant} {...card} />
          ))}
        </ProductGrid>
      </PreviewFrame>
      <PreviewFrame title="CatalogMessage" figmaNode="101:3795 · 101:4079" width={1040}>
        <CatalogMessage
          state="emptySearch"
          title="Không tìm thấy kết quả"
          description="Thử từ khóa khác hoặc thay đổi bộ lọc."
          actionLabel="Xóa bộ lọc"
          onAction={() => {}}
        />
      </PreviewFrame>
      <PreviewFrame title="CatalogFeedback" figmaNode="101:4777 · 101:4914 · 101:5047" width={1040}>
        <CatalogFeedback
          at="top"
          message="Không cập nhật được danh sách."
          retryLabel="Thử lại"
          onRetry={() => {}}
        />
        <CatalogFeedback at="end" loadingLabel="Đang tải thêm…" />
        <CatalogFeedback
          at="end"
          message="Không tải được thêm"
          retryLabel="Thử lại"
          onRetry={() => {}}
        />
      </PreviewFrame>
      <PreviewFrame title="StoreCatalogLayout · Wide" figmaNode="33:1390" width="wide">
        <Catalog />
      </PreviewFrame>

      <PreviewFrame title="StoreCatalogLayout · Medium" figmaNode="33:1390" width={1024}>
        <Catalog />
      </PreviewFrame>

      <PreviewFrame title="StoreCatalogLayout · Narrow" figmaNode="33:1573" width="narrow">
        <Catalog />
      </PreviewFrame>

      <PreviewFrame title="ProductGallery" figmaNode="128:5654" width={1088}>
        <div className={classes.row}>
          <Galleries />
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductGallery · Narrow" figmaNode="128:5654" width="narrow">
        <div className={classes.narrow}>
          <Galleries />
        </div>
      </PreviewFrame>

      <PreviewFrame title="ProductDetailLayout · Unit · Wide" figmaNode="123:5490" width="wide">
        <PageContainer spacing="page">
          <ProductDetailSample />
        </PageContainer>
      </PreviewFrame>

      <PreviewFrame title="ProductDetailLayout · Weight · Wide" figmaNode="123:5609" width="wide">
        <PageContainer spacing="page">
          <ProductDetailSample weight />
        </PageContainer>
      </PreviewFrame>

      <PreviewFrame title="ProductDetailLayout · Medium" figmaNode="123:5490" width={1024}>
        <PageContainer spacing="page">
          <ProductDetailSample />
        </PageContainer>
      </PreviewFrame>

      <PreviewFrame title="ProductDetailLayout · Unit · Narrow" figmaNode="123:5549" width="narrow">
        <PageContainer spacing="page">
          <ProductDetailSample />
        </PageContainer>
      </PreviewFrame>

      <PreviewFrame
        title="ProductDetailLayout · Weight · Narrow"
        figmaNode="123:5660"
        width="narrow"
      >
        <PageContainer spacing="page">
          <ProductDetailSample weight />
        </PageContainer>
      </PreviewFrame>
    </>
  );
}
