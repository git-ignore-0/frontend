/** Upper end of the public price filter, in VND. The domain is fixed: no catalog maximum query. */
export const PRICE_RANGE_MAX = 99_000_000;

// Logarithmic above this price, close to linear below it, so low prices get room on a slider.
// 10,000 reproduces the thumb positions of the Figma selected example.
const PIVOT = 10_000;
/** Smallest price step; below the distance between two 1% positions, so each gives a new price. */
const MIN_UNIT = 500;
const SPAN = Math.log1p(PRICE_RANGE_MAX / PIVOT);

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** Slider position, 0 to 1, of a price. */
export function priceToPosition(price: number): number {
  return Math.log1p(clamp(price, PRICE_RANGE_MAX) / PIVOT) / SPAN;
}

/** Price at a slider position, rounded to three significant digits and at least to 500. */
export function positionToPrice(position: number): number {
  if (position >= 1) return PRICE_RANGE_MAX;
  const raw = Math.expm1(clamp(position, 1) * SPAN) * PIVOT;
  const unit = Math.max(MIN_UNIT, 10 ** (Math.floor(Math.log10(raw)) - 2));
  return Math.min(Math.round(raw / unit) * unit, PRICE_RANGE_MAX);
}
