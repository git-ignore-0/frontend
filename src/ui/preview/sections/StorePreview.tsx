"use client";

import { useState } from "react";
import { PRICE_RANGE_MAX } from "@/lib/price-range";
import { CategoryTree, type CategoryItem } from "../../commerce/store/CategoryTree";
import { ProductCard, type ProductCardProps } from "../../commerce/store/ProductCard";
import { ProductGallery } from "../../commerce/store/ProductGallery";
import { StoreBanner } from "../../commerce/store/StoreBanner";
import { StoreFilters, type PriceBound } from "../../commerce/store/StoreFilters";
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
      onReset={() => {
        setPrice([0, PRICE_RANGE_MAX]);
        setCsaOnly(false);
      }}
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

function Categories({ selected }: { selected: string }) {
  const [selectedId, setSelectedId] = useState(selected);
  const [expandedIds, setExpandedIds] = useState(["vegetables"]);
  return (
    <CategoryTree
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
  priceText: "20.000 ₫",
  unitText: "/ 500 g",
  csaText: "1 điểm · Rau củ",
};

const CARDS: CardExample[] = [
  { variant: "Unit", ...GREENS, state: "available" },
  {
    variant: "Weight",
    name: "Cà chua",
    subtitle: "Cà chua chín tự nhiên",
    priceText: "35.000 ₫",
    unitText: "/ kg",
    state: "available",
  },
  {
    variant: "Unavailable",
    name: "Trứng gà",
    subtitle: "Trứng gà thả vườn",
    priceText: "40.000 ₫",
    unitText: "/ 10 quả",
    state: "unavailable",
  },
  {
    variant: "UnitNonCsa",
    name: "Gạo lứt hữu cơ",
    priceText: "65.000 ₫",
    unitText: "/ 1 kg",
    state: "available",
  },
  {
    variant: "UnavailableCsa",
    name: "Cải bó xôi hữu cơ theo mùa",
    subtitle: "Rau ăn lá theo mùa",
    priceText: "25.000 ₫",
    unitText: "/ 500 g",
    csaText: "1 điểm · Rau củ quả theo mùa",
    state: "unavailable",
  },
  {
    variant: "WeightUnavailable",
    name: "Bí đỏ hồ lô",
    priceText: "30.000 ₫",
    unitText: "/ kg",
    state: "unavailable",
  },
  { variant: "Đã thêm", ...GREENS, state: "added" },
  { variant: "Có ảnh", ...GREENS, state: "available", imageSrc: "/ui-preview/gallery-1.jpg" },
];

// Stands in for the cart: adding switches the card to `added`.
function Card({ variant, state, ...product }: CardExample) {
  const [current, setCurrent] = useState(state);
  return (
    <div>
      <span className={classes.caption}>{variant}</span>
      <ProductCard
        {...product}
        state={current}
        labels={{
          add: "Thêm vào giỏ",
          added: "Đã thêm vào giỏ",
          unavailable: "Hết hàng",
          imagePlaceholder: "Ảnh sản phẩm",
        }}
        onOpen={() => {}}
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
    </>
  );
}
