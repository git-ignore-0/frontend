// Figma QuantitySelector 7:46.
import { MinusIcon, PlusIcon } from "../../shared/icons";
import { LiveMessage } from "../../shared/LiveMessage";
import { lockedPress } from "../../shared/soft-disabled";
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
  /** Blocks both buttons without the disabled look, when the parent fades the whole line. */
  locked?: boolean;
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
  locked,
  onChange,
  describedBy,
}: QuantitySelectorProps) {
  const atLimit = value >= max;
  const decreaseBlocked = Boolean(disabled) || value <= min;
  const increaseBlocked = Boolean(disabled) || atLimit;
  const press = (blocked: boolean, next: number) => ({
    "data-disabled": blocked || undefined,
    ...lockedPress(blocked || locked, () => onChange(next)),
  });

  return (
    <div className={classes.root} data-state={atLimit ? "atLimit" : "default"}>
      <div className={classes.stepper}>
        <button
          type="button"
          className={classes.button}
          aria-label={labels.decrease}
          {...press(decreaseBlocked, Math.min(value - 1, max))}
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
          {...press(increaseBlocked, Math.max(value + 1, min))}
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
