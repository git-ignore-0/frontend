// The column of order cards and its status filter in Figma "Orders · List" (160:4909).
import { Select, VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";
import { ChevronIcon } from "../../shared/icons";
import { OrderCardSkeleton } from "./OrderCardSkeleton";
import classes from "./OrderList.module.css";

/** `children`: `li` elements, each with an `OrderCard`. `footer`: a `ListFooter`. */
export function OrderList({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <div className={classes.root}>
      {/* Safari drops the list role of a `ul` without markers. */}
      <ul className={classes.list} role="list">
        {children}
      </ul>
      {footer}
    </div>
  );
}

/** Four cards, two below 768 px. */
export function OrderListSkeleton({ label }: { label: string }) {
  return (
    <div className={classes.list}>
      <VisuallyHidden component="span" role="status">
        {label}
      </VisuallyHidden>
      {[0, 1, 2, 3].map((card) => (
        <div key={card} className={classes.placeholder}>
          <OrderCardSkeleton />
        </div>
      ))}
    </div>
  );
}

export type OrderStatusFilterProps<Value extends string> = {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
};

export function OrderStatusFilter<Value extends string>({
  label,
  value,
  options,
  onChange,
}: OrderStatusFilterProps<Value>) {
  return (
    <Select
      className={classes.filter}
      classNames={{ dropdown: classes.dropdown, option: classes.option }}
      aria-label={label}
      data={options}
      value={value}
      allowDeselect={false}
      maxDropdownHeight={400}
      rightSection={<ChevronIcon direction="down" />}
      rightSectionPointerEvents="none"
      onChange={(next) => {
        if (next) onChange(next as Value);
      }}
    />
  );
}
