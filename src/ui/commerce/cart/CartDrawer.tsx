// Figma Cart / Overlay 33:1939 (Wide), 33:2034 (Narrow) and Cart / States 58:2294: the lines scroll
// between the header and a footer that always stays, even with an empty or loading cart.
import { Button } from "@mantine/core";
import { Children, useId, type ReactNode } from "react";
import { LiveMessage } from "../../shared/LiveMessage";
import { SidePanel } from "../../shared/SidePanel";
import { lockedPress, softDisabled } from "../../shared/soft-disabled";
import classes from "./CartDrawer.module.css";

export type CartDrawerProps = {
  opened: boolean;
  title: string;
  /** `CartList` of `CartItem`s, or a `SidePanelMessage`. */
  children: ReactNode;
  subtotalText: string;
  /** Under the subtotal label: why checkout is blocked. */
  statusText?: string;
  /** `checking`: the lines are checked again. `processing`: an order is being placed. */
  checkout: "ready" | "blocked" | "checking" | "processing";
  labels: {
    close: string;
    subtotal: string;
    checkout: string;
    /** Replace `checkout` in those two states. */
    checking: string;
    processing: string;
    continue: string;
  };
  onClose: () => void;
  onCheckout: () => void;
  onContinue: () => void;
};

export function CartDrawer({
  opened,
  title,
  children,
  subtotalText,
  statusText,
  checkout,
  labels,
  onClose,
  onCheckout,
  onContinue,
}: CartDrawerProps) {
  const statusId = useId();
  const working = checkout === "checking" || checkout === "processing";
  return (
    <SidePanel
      opened={opened}
      title={title}
      closeLabel={labels.close}
      onClose={onClose}
      footer={
        <>
          <div className={classes.summary}>
            <div className={classes.summaryText}>
              <span className={classes.subtotalLabel}>{labels.subtotal}</span>
              <LiveMessage visible id={statusId} className={classes.status}>
                {statusText}
              </LiveMessage>
            </div>
            <span className={classes.subtotal}>{subtotalText}</span>
          </div>
          <Button
            fullWidth
            loading={working}
            aria-describedby={statusText ? statusId : undefined}
            {...softDisabled(checkout === "blocked", onCheckout)}
          >
            {working ? labels[checkout] : labels.checkout}
          </Button>
          <Button
            fullWidth
            variant="subtle"
            size="compact"
            className={classes.continue}
            {...lockedPress(checkout === "processing", onContinue)}
          >
            {labels.continue}
          </Button>
        </>
      }
    >
      {children}
    </SidePanel>
  );
}

/** The cart lines, with a rule between them. */
export function CartList({ children }: { children: ReactNode }) {
  return (
    <ul className={classes.list}>
      {Children.map(children, (child) => (
        <li className={classes.item}>{child}</li>
      ))}
    </ul>
  );
}
