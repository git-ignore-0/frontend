"use client";
// Figma ProductDetail 123:5490 / 123:5609, "Product purchase" column.
import { Button, Divider } from "@mantine/core";
import type { ReactNode } from "react";
import { softDisabled } from "../../shared/soft-disabled";
import classes from "./ProductPurchase.module.css";

export type ProductSupplier = {
  id: string;
  /** Before the name, e.g. "Trồng bởi". */
  prefix: string;
  name: string;
  location?: string;
  /** The farm's own page; the name is plain text without one. */
  href?: string;
};

export type ProductPurchaseProps = {
  title: string;
  /** `h2` where the page already has its `h1`, as in the preview. */
  titleAs?: "h1" | "h2";
  badge?: string;
  subtitle?: string;
  priceText: string;
  unitText: string;
  shortDescription?: string;
  /** For example that the content is shown in another language. */
  notice?: string;
  /** The quantity or weight field, under `labels.control`. */
  control: ReactNode;
  canAdd: boolean;
  onAdd: () => void;
  /** The purchase bound, or why adding is blocked; it describes the field and the button. */
  boundText: string;
  boundTone: "muted" | "error";
  boundId: string;
  lineAmountText: string;
  suppliers: ProductSupplier[];
  labels: {
    control: string;
    add: string;
    lineAmount: string;
    /** Names the list for screen readers. */
    suppliers: string;
  };
};

export function ProductPurchase({
  title,
  titleAs: Title = "h1",
  badge,
  subtitle,
  priceText,
  unitText,
  shortDescription,
  notice,
  control,
  canAdd,
  onAdd,
  boundText,
  boundTone,
  boundId,
  lineAmountText,
  suppliers,
  labels,
}: ProductPurchaseProps) {
  return (
    <div className={classes.root}>
      {badge ? <span className={classes.badge}>{badge}</span> : null}
      <div className={classes.heading}>
        <Title className={classes.title}>{title}</Title>
        {subtitle ? <p className={classes.subtitle}>{subtitle}</p> : null}
      </div>
      <p className={classes.price}>
        <span className={classes.priceValue}>{priceText}</span>
        <span className={classes.unit}>{unitText}</span>
      </p>
      {shortDescription ? <p className={classes.text}>{shortDescription}</p> : null}
      {notice ? <p className={classes.notice}>{notice}</p> : null}
      <div className={classes.purchase}>
        <p className={classes.label}>{labels.control}</p>
        <div className={classes.buy}>
          <div className={classes.control}>{control}</div>
          <Button
            className={classes.add}
            aria-describedby={boundId}
            {...softDisabled(!canAdd, onAdd)}
          >
            {labels.add}
          </Button>
        </div>
        <p id={boundId} className={classes.bound} data-tone={boundTone} role="status">
          {boundText}
        </p>
        <p className={classes.amount}>
          <span className={classes.label}>{labels.lineAmount}</span>
          <span className={classes.amountValue}>{lineAmountText}</span>
        </p>
      </div>
      {suppliers.length ? (
        <>
          <Divider className={classes.divider} />
          <ul className={classes.supplierList} aria-label={labels.suppliers}>
            {suppliers.map(({ id, prefix, name, location, href }) => (
              <li key={id}>
                {prefix}{" "}
                {href ? (
                  <a className={classes.supplierName} href={href}>
                    {name}
                  </a>
                ) : (
                  <span className={classes.supplierName}>{name}</span>
                )}
                {location ? `, ${location}` : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
