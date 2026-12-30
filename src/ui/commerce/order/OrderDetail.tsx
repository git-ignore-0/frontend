// The page of one order, Figma Orders · Detail 162:5519, Share 230:8501 and Lookup 230:8502.
import { VisuallyHidden } from "@mantine/core";
import type { MouseEvent, ReactNode, Ref } from "react";
import { BackLink, type BackLinkProps } from "../../shared/BackLink";
import card from "../../shared/Card.module.css";
import { isPlainPrimaryClick } from "../../shared/link-click";
import { PageContainer } from "../../shared/PageContainer";
import text from "../../shared/Text.module.css";
import { TitledCard } from "../../shared/TitledCard";
import classes from "./OrderDetail.module.css";

export type OrderPageProps = {
  /** The page's `h1`, for screen readers only. */
  title: string;
  back: BackLinkProps;
  children: ReactNode;
};

/** An order outside the account frame: looked up, shared or placed as a guest. */
export function OrderPage({ title, back, children }: OrderPageProps) {
  return (
    <PageContainer spacing="page">
      <VisuallyHidden component="h1">{title}</VisuallyHidden>
      <div className={classes.page}>
        <div className={classes.back}>
          <BackLink {...back} />
        </div>
        {children}
      </div>
    </PageContainer>
  );
}

export type OrderHeadingProps = {
  title: string;
  /** The title names the order; it is smaller then, as drawn. */
  named?: boolean;
  /** Beside the title. */
  action?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
};

/** The title stays the same element while the order loads, so it keeps the focus. */
export function OrderHeading({ title, named, action, titleRef }: OrderHeadingProps) {
  return (
    <div className={classes.heading} data-named={named || undefined}>
      <h2 ref={titleRef} className={classes.title} tabIndex={-1}>
        {title}
      </h2>
      {action}
    </div>
  );
}

export type OrderDetailLayoutProps = {
  delivery: ReactNode;
  /** The products and what follows them. */
  main: ReactNode;
  status: ReactNode;
  /** Where a return stands, right after the status. */
  returned?: ReactNode;
  /** The summary and the actions. */
  side: ReactNode;
};

/** Two columns; one below 768 px, with the status right after the delivery. */
export function OrderDetailLayout({
  delivery,
  main,
  status,
  returned,
  side,
}: OrderDetailLayoutProps) {
  return (
    <div className={classes.layout}>
      <div className={classes.column}>
        <div data-slot="delivery">{delivery}</div>
        {main}
      </div>
      <div className={classes.column}>
        <div data-slot="status">{status}</div>
        {returned && <div data-slot="status">{returned}</div>}
        {side}
      </div>
    </div>
  );
}

export type OrderSectionProps = {
  title: string;
  /** Colours the title: `status` as a state reached, `cancelled` as an error. */
  tone?: "status" | "cancelled";
  /** At the right of the title. */
  badge?: { label: string; tone: "neutral" | "warning" | "success" | "error" };
  children: ReactNode;
};

/** One card of the page. */
export function OrderSection({ title, tone, badge, children }: OrderSectionProps) {
  return (
    <TitledCard
      title={title}
      className={classes.card}
      data-tone={tone}
      aside={
        badge && (
          <span className={`${classes.status} ${text.caption}`} data-tone={badge.tone}>
            {badge.label}
          </span>
        )
      }
    >
      {children}
    </TitledCard>
  );
}

export type OrderRow = {
  label: string;
  value: string;
  /** What explains the value, below the row. */
  caption?: string;
  /** `total` stands out; `plain` is a dark label. */
  kind?: "total" | "plain";
  /** A line above it. */
  divided?: boolean;
  /** The value is what someone wrote and may take several lines. */
  written?: boolean;
};

export function OrderRows({ rows }: { rows: OrderRow[] }) {
  return (
    <dl className={classes.rows}>
      {rows.map(({ label, value, caption, kind, divided, written }, index) => (
        <div
          // Two products can share a name, so a label is no key. The rows keep no state.
          key={index}
          className={classes.row}
          data-divided={divided || undefined}
          data-written={written || undefined}
        >
          <dt className={kind === "total" ? text.label : kind ? undefined : text.muted}>{label}</dt>
          <dd className={kind === "total" ? text.subheading : text.label}>{value}</dd>
          {caption && <dd className={`${classes.caption} ${text.caption}`}>{caption}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function OrderDivider() {
  return <div className={card.divider} />;
}

/** What the store changed, above the products. */
export function OrderNotice({ children }: { children: ReactNode }) {
  return (
    <p className={`${classes.notice} ${text.caption}`} role="status">
      {children}
    </p>
  );
}

/** What the customer wrote, with its line breaks. */
export function OrderNoteText({ children }: { children: string }) {
  return <p className={classes.noteText}>{children}</p>;
}

export function OrderProducts({ children }: { children: ReactNode }) {
  // Safari drops the list role of a list without markers.
  return (
    <ul className={classes.products} role="list">
      {children}
    </ul>
  );
}

/** The CSA points a product used, below it. */
export function OrderPoints({ children }: { children: ReactNode }) {
  return <span className={`${classes.points} ${text.caption}`}>{children}</span>;
}

export type OrderLinkProps = {
  href: string;
  /** Unmodified primary clicks only: call `preventDefault()` to open the page in the app. */
  onOpen?: (event: MouseEvent) => void;
  children: ReactNode;
};

export function OrderLink({ href, onOpen, children }: OrderLinkProps) {
  return (
    <a
      className={`${classes.link} ${text.label}`}
      href={href}
      onClick={(event) => {
        if (isPlainPrimaryClick(event)) onOpen?.(event);
      }}
    >
      {children}
    </a>
  );
}

/** The buttons side by side, as wide as the column. */
export function OrderActions({ children }: { children: ReactNode }) {
  return <div className={classes.actions}>{children}</div>;
}
