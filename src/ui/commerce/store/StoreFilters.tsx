"use client";

// Figma StoreFilters 45:2104. The parent owns every value and validates the range.
import { Button, Checkbox, NumberInput, RangeSlider } from "@mantine/core";
import { useId, useState } from "react";
import { money } from "@/lib/format";
import { positionToPrice, PRICE_RANGE_MAX, priceToPosition } from "@/lib/price-range";
import { describedByAttributes } from "../../shared/described-by";
import { LiveMessage } from "../../shared/LiveMessage";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./StoreFilters.module.css";

/** A bound in VND; `""` is a cleared field and leaves that side open. */
export type PriceBound = number | "";

export type StoreFiltersProps = {
  priceMin: PriceBound;
  priceMax: PriceBound;
  csaOnly: boolean;
  /** Why the typed range is invalid; its presence is the Figma InvalidRange state. */
  error?: string;
  labels: {
    /** Card title; on Mobile only the accessible name of the group. */
    title: string;
    csaOnly: string;
    price: string;
    from: string;
    to: string;
    reset: string;
    apply: string;
  };
  /** `none` when the parent draws Reset and Apply, as in a Drawer footer. Below 1280 they are never drawn. */
  actions?: "inline" | "none";
  onPriceChange: (priceMin: PriceBound, priceMax: PriceBound) => void;
  /** The parent applies CSA on its own; Apply and Reset sit in the price group and are for the price. */
  onCsaChange: (csaOnly: boolean) => void;
  onApply: () => void;
  onReset: () => void;
};

/** Slider positions; the slider runs on them, not on prices. */
const STEPS = 100;

// Mantine reports text while a number is incomplete.
const toBound = (value: number | string | bigint): PriceBound =>
  value === "" || !Number.isFinite(Number(value)) ? "" : Number(value);

export function StoreFilters({
  priceMin,
  priceMax,
  csaOnly,
  error,
  labels,
  actions = "inline",
  onPriceChange,
  onCsaChange,
  onApply,
  onReset,
}: StoreFiltersProps) {
  const errorId = useId();
  const headingId = useId();
  const min = priceMin === "" ? 0 : priceMin;
  const max = priceMax === "" ? PRICE_RANGE_MAX : priceMax;
  const valid = !error && min <= max;
  // The slider keeps the last valid selection while the typed range is invalid.
  const [kept, setKept] = useState<[number, number]>(valid ? [min, max] : [0, PRICE_RANGE_MAX]);
  if (valid && (kept[0] !== min || kept[1] !== max)) setKept([min, max]);
  const selected: [number, number] = valid ? [min, max] : kept;
  const positions: [number, number] = [
    priceToPosition(selected[0]) * STEPS,
    priceToPosition(selected[1]) * STEPS,
  ];

  const slide = (next: [number, number]) => {
    const [a, b] = next.map((position, i) => {
      // A press rounds a typed price's position to a step, so within half a step is unmoved and
      // keeps the exact price. A key clamped to an end can move less, so an end always counts.
      const delta = Math.abs(position - positions[i]);
      const atEnd = position === 0 || position === STEPS;
      return delta < 0.001 || (delta < 0.5 && !atEnd)
        ? selected[i]
        : positionToPrice(position / STEPS);
    });
    const [low, high] = [Math.min(a, b), Math.max(a, b)];
    // Otherwise a mere press would replace an invalid typed range with the kept one.
    if (low !== selected[0] || high !== selected[1]) onPriceChange(low, high);
  };

  const field = (
    label: string,
    value: PriceBound,
    end: number,
    change: (v: PriceBound) => void,
  ) => (
    <NumberInput
      className={
        value === "" || value === end ? `${classes.field} ${classes.unset}` : classes.field
      }
      classNames={{ wrapper: classes.wrapper, input: classes.input, label: classes.label }}
      label={label}
      value={value}
      min={0}
      max={PRICE_RANGE_MAX}
      clampBehavior="strict"
      inputMode="numeric"
      allowDecimal={false}
      allowNegative={false}
      allowLeadingZeros={false}
      thousandSeparator="."
      decimalSeparator=","
      hideControls
      error={Boolean(error)}
      attributes={describedByAttributes(Boolean(error) && errorId)}
      onChange={(next) => change(toBound(next))}
    />
  );

  const state = error
    ? "invalidRange"
    : min > 0 || max < PRICE_RANGE_MAX
      ? "priceSelected"
      : "default";

  return (
    <div
      className={`${card.card} ${classes.root}`}
      role="group"
      aria-label={labels.title}
      data-state={state}
    >
      <span className={`${text.label} ${classes.title}`} aria-hidden="true">
        {labels.title}
      </span>
      <Checkbox
        checked={csaOnly}
        label={labels.csaOnly}
        onChange={(event) => onCsaChange(event.currentTarget.checked)}
      />
      <hr className={classes.divider} />
      <div className={classes.price} role="group" aria-labelledby={headingId}>
        <span id={headingId} className={text.label}>
          {labels.price}
        </span>
        <RangeSlider
          classNames={{
            root: classes.slider,
            track: classes.track,
            thumb: classes.thumb,
          }}
          size={6}
          thumbSize={18}
          min={0}
          max={STEPS}
          minRange={0}
          precision={4}
          label={null}
          value={positions}
          thumbFromLabel={`${labels.price}: ${labels.from}`}
          thumbToLabel={`${labels.price}: ${labels.to}`}
          thumbValueText={(position) =>
            money(selected[Math.abs(position - positions[0]) < 0.001 ? 0 : 1])
          }
          onChange={slide}
        />
        <div className={classes.bounds}>
          {field(labels.from, priceMin, 0, (value) => onPriceChange(value, priceMax))}
          {field(labels.to, priceMax, PRICE_RANGE_MAX, (value) => onPriceChange(priceMin, value))}
        </div>
        <LiveMessage visible id={errorId} className={classes.error}>
          {error}
        </LiveMessage>
        {actions === "inline" ? (
          <div className={classes.actions}>
            <Button variant="outline" size="compact" onClick={onReset}>
              {labels.reset}
            </Button>
            <Button size="compact" disabled={Boolean(error)} onClick={onApply}>
              {labels.apply}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
