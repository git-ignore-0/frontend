// Figma ProductCard 7:88, purchase states 102:5420. The parent formats every text.
import { Button, UnstyledButton } from "@mantine/core";
import { useId } from "react";
import { softDisabled } from "../../shared/soft-disabled";
import { ImagePlaceholder, Thumbnail } from "../../shared/Thumbnail";
import stretched from "../../shared/StretchedTarget.module.css";
import classes from "./ProductCard.module.css";

export type ProductCardState = "available" | "added" | "unavailable";

export type ProductCardProps = {
  name: string;
  subtitle?: string;
  imageSrc?: string;
  /** Empty by default: the name beside the picture already says what it is. */
  imageAlt?: string;
  priceText: string;
  /** Sale unit, e.g. per weight or per piece. */
  unitText: string;
  /** CSA badge over the picture; none when the product is not in CSA. */
  csaText?: string;
  state: ProductCardState;
  labels: { add: string; added: string; unavailable: string; imagePlaceholder?: string };
  /** The product page; pressing anywhere on the card but the action follows it. */
  href: string;
  onAdd: () => void;
};

export function ProductCard({
  name,
  subtitle,
  imageSrc,
  imageAlt = "",
  priceText,
  unitText,
  csaText,
  state,
  labels,
  href,
  onAdd,
}: ProductCardProps) {
  const added = state === "added";
  const nameId = useId();
  return (
    <div className={classes.root} data-state={state}>
      <div className={classes.media}>
        <Thumbnail className={classes.image} src={imageSrc} alt={imageAlt}>
          <ImagePlaceholder text={labels.imagePlaceholder} />
        </Thumbnail>
        {csaText && <span className={classes.badge}>{csaText}</span>}
      </div>
      <div className={classes.heading}>
        {/* Its ::after covers the card, so the whole card opens without nesting controls. */}
        <UnstyledButton
          component="a"
          id={nameId}
          className={`${stretched.target} ${classes.open}`}
          href={href}
        >
          {name}
        </UnstyledButton>
        {subtitle && <span className={classes.subtitle}>{subtitle}</span>}
      </div>
      <div className={classes.price}>
        <span className={classes.amount}>{priceText}</span>
        <span className={classes.unit}>{unitText}</span>
      </div>
      {/* `added` keeps the focus of whoever just added; `unavailable` is natively disabled. */}
      <Button
        variant="outline"
        fullWidth
        className={classes.action}
        disabled={state === "unavailable"}
        aria-describedby={nameId}
        {...softDisabled(added, onAdd)}
      >
        {labels[state === "available" ? "add" : state]}
      </Button>
    </div>
  );
}
