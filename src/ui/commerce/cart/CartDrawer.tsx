// Figma Cart / Overlay 33:1939 (Wide), 33:2034 (Narrow) and Cart / States 58:2294: the lines scroll
// between the header and a footer that always stays, even with an empty or loading cart.
import { Button, Drawer } from "@mantine/core";
import { Children, useId, type ReactNode } from "react";
import { DataState, type DataStateProps } from "../../shared/DataState";
import { drawerCloseButton } from "../../shared/drawer-close";
import drawer from "../../shared/Drawer.module.css";
import { LiveMessage } from "../../shared/LiveMessage";
import { lockedPress, softDisabled } from "../../shared/soft-disabled";
import classes from "./CartDrawer.module.css";

export type CartDrawerProps = {
  opened: boolean;
  title: string;
  /** `CartList` of `CartItem`s, or a `CartMessage`. */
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
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      title={title}
      closeButtonProps={drawerCloseButton(labels.close)}
      classNames={{
        root: classes.root,
        content: classes.content,
        header: `${drawer.header} ${classes.header}`,
        title: drawer.title,
        body: classes.body,
      }}
    >
      <div className={classes.scroll}>{children}</div>
      <div className={classes.footer}>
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
      </div>
    </Drawer>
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

/** A DataState in place of the lines: loading at the top, the others in the middle. */
export function CartMessage(props: DataStateProps) {
  const loading = props.state.startsWith("loading");
  return (
    <div className={classes.message} data-placement={loading ? "top" : "middle"}>
      <DataState {...props} />
    </div>
  );
}
