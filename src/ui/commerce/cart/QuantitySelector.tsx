// Figma QuantitySelector 7:46.
import { MinusIcon, PlusIcon } from "../../shared/icons";
import { LiveMessage } from "../../shared/LiveMessage";
import { softDisabled } from "../../shared/soft-disabled";
import classes from "./QuantitySelector.module.css";

export type QuantitySelectorProps = {
  value: number;
  min: number;
  max: number;
  /** Caption shown once `value` reaches `max` (Figma AtLimit). */
  limitMessage?: string;
  labels: { decrease: string; increase: string };
  /** Blocks both buttons, e.g. while the cart is updating. */
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Id of the text that states the bound; describes the increase button. */
  describedBy?: string;
};

export function QuantitySelector({
  value,
  min,
  max,
  limitMessage,
  labels,
  disabled,
  onChange,
  describedBy,
}: QuantitySelectorProps) {
  const atLimit = value >= max;
  const decreaseBlocked = disabled || value <= min;
  const increaseBlocked = disabled || atLimit;

  return (
    <div className={classes.root} data-state={atLimit ? "atLimit" : "default"}>
      <div className={classes.stepper}>
        <button
          type="button"
          className={classes.button}
          aria-label={labels.decrease}
          {...softDisabled(decreaseBlocked, () => onChange(Math.min(value - 1, max)))}
        >
          <MinusIcon />
        </button>
        <span className={classes.separator} aria-hidden="true" />
        {/* `output` has the status role, so a new quantity is announced. */}
        <output className={classes.value}>{value}</output>
        <span className={classes.separator} aria-hidden="true" />
        <button
          type="button"
          className={classes.button}
          aria-label={labels.increase}
          aria-describedby={describedBy}
          {...softDisabled(increaseBlocked, () => onChange(Math.max(value + 1, min)))}
        >
          <PlusIcon />
        </button>
      </div>
      <LiveMessage visible>
        {atLimit && limitMessage ? <p className={classes.limit}>{limitMessage}</p> : null}
      </LiveMessage>
    </div>
  );
}
