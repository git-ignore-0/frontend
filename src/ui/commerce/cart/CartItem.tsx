// Figma CartItem 7:155. The parent owns the cart line: it formats every text and picks the control.
import { Button } from "@mantine/core";
import type { ReactNode } from "react";
import { LiveMessage } from "../../shared/LiveMessage";
import { busy, softDisabled } from "../../shared/soft-disabled";
import { ImagePlaceholder, Thumbnail } from "../../shared/Thumbnail";
import classes from "./CartItem.module.css";

export type CartItemState = "ready" | "changed" | "refreshError" | "unavailable" | "weightInvalid";

export type CartItemProps = {
  name: string;
  imageSrc?: string;
  /** Unit maximum or weight range; the reason in red when `weightInvalid`. */
  metaText?: string;
  /** Id of the `metaText` element; pass the same id as the control's `describedBy`. */
  metaId?: string;
  /** Unit price. */
  priceText?: string;
  /** Line total; a dash is drawn instead unless `ready`. */
  totalText?: string;
  /** QuantitySelector (without `limitMessage`) or WeightInput; shown when ready or weightInvalid. */
  control: ReactNode;
  state: CartItemState;
  /** Caption of `changed`, `refreshError` and `unavailable`. */
  message?: string;
  labels: {
    remove: string;
    reload: string;
    /** Replaces `reload` while reloading. */
    reloading?: string;
    imagePlaceholder?: string;
  };
  reloading?: boolean;
  /** Refuses removal and reload, e.g. while the cart is checked; the parent disables `control`. */
  disabled?: boolean;
  onRemove: () => void;
  onReload?: () => void;
};

export function CartItem({
  name,
  imageSrc,
  metaText,
  metaId,
  priceText,
  totalText,
  control,
  state,
  message,
  labels,
  reloading,
  disabled,
  onRemove,
  onReload,
}: CartItemProps) {
  // Otherwise the product data is stale or gone, so none of it is shown.
  const current = state === "ready" || state === "weightInvalid";
  const problem = state === "weightInvalid" ? metaText : current ? undefined : message;
  // Cleared while reloading, so the same error is read again if the retry fails.
  const announcement = problem && !reloading ? `${name}: ${problem}` : "";
  const total =
    state === "ready" && totalText ? (
      <span className={classes.total}>{totalText}</span>
    ) : (
      <span className={classes.dash} aria-hidden="true">
        —
      </span>
    );

  return (
    <div className={classes.root} data-state={state}>
      {/* The name is beside it, so the picture is decorative. */}
      <Thumbnail className={classes.image} src={imageSrc}>
        <ImagePlaceholder text={labels.imagePlaceholder} />
      </Thumbnail>
      <div className={classes.details}>
        <div className={classes.heading}>
          <span className={classes.name}>{name}</span>
          <button
            type="button"
            className={classes.remove}
            aria-label={`${labels.remove} ${name}`}
            {...softDisabled(disabled, onRemove)}
          >
            {labels.remove}
          </button>
        </div>
        {current ? (
          <>
            <div className={classes.info}>
              <span id={metaId} className={classes.meta}>
                {metaText}
              </span>
              <span className={classes.price}>{priceText}</span>
            </div>
            <div className={classes.actions}>
              {control}
              {total}
            </div>
          </>
        ) : state === "unavailable" ? (
          <div className={classes.ended}>
            <p className={classes.message}>{message}</p>
            {total}
          </div>
        ) : (
          <>
            <p className={classes.message}>{message}</p>
            <div className={classes.actions}>
              {onReload ? (
                // Not Mantine `loading`: it disables natively, which drops keyboard focus.
                <Button
                  variant="outline"
                  className={classes.reload}
                  {...(reloading ? busy(true, onReload) : softDisabled(disabled, onReload))}
                >
                  {reloading ? (labels.reloading ?? labels.reload) : labels.reload}
                </Button>
              ) : (
                <span />
              )}
              {total}
            </div>
          </>
        )}
        {/* In weightInvalid only the colour of the bound changes, which is silent. */}
        <LiveMessage>{announcement}</LiveMessage>
      </div>
    </div>
  );
}
