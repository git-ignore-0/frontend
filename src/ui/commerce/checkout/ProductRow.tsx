// Figma ProductRow 7:107. The parent formats every text.
import text from "../../shared/Text.module.css";
import { Thumbnail } from "../../shared/Thumbnail";
import classes from "./ProductRow.module.css";

export type ProductRowProps = {
  name: string;
  imageSrc?: string;
  imageAlt?: string;
  quantityText: string;
  amountText: string;
  /** The store took the line out: its quantity is struck through. */
  removed?: boolean;
  /** What happened to the line. */
  note?: string;
  /** The line changed after ordering: what was ordered and what it cost then. */
  adjusted?: { orderedText?: string; previousAmountText: string };
};

export function ProductRow({
  name,
  imageSrc,
  imageAlt,
  quantityText,
  amountText,
  removed,
  note,
  adjusted,
}: ProductRowProps) {
  return (
    <div className={classes.root} data-state={adjusted ? "adjusted" : "default"}>
      <Thumbnail className={classes.image} src={imageSrc} alt={imageAlt} />
      <div className={classes.details}>
        <span className={text.label}>{name}</span>
        <span className={`${text.caption} ${text.muted}`}>
          {removed ? <del>{quantityText}</del> : quantityText}
        </span>
        {note && <span className={`${text.caption} ${text.muted}`}>{note}</span>}
        {adjusted?.orderedText && (
          <span className={`${text.caption} ${text.muted}`}>{adjusted.orderedText}</span>
        )}
      </div>
      <div className={classes.amounts}>
        <span className={text.label}>{amountText}</span>
        {adjusted && (
          <del className={`${text.caption} ${text.muted}`}>{adjusted.previousAmountText}</del>
        )}
      </div>
    </div>
  );
}
