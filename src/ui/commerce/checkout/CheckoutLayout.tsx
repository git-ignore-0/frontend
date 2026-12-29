// The checkout page, Figma 289:16238: columns of 592 and 400, one column when narrow.
import type { ReactNode } from "react";
import { BackLink, type BackLinkProps } from "../../shared/BackLink";
import { PageContainer } from "../../shared/PageContainer";
import text from "../../shared/Text.module.css";
import { TitledCard, type TitledCardProps } from "../../shared/TitledCard";
import classes from "./CheckoutLayout.module.css";

export type CheckoutPageProps = {
  title: string;
  /** Above the title. Not drawn in Figma. */
  back: BackLinkProps;
  children: ReactNode;
};

/** The page without its columns, for a message in their place. */
export function CheckoutPage({ title, back, children }: CheckoutPageProps) {
  return (
    <PageContainer spacing="page">
      <div className={classes.page}>
        <div className={classes.back}>
          <BackLink {...back} />
        </div>
        <h1 className={classes.title}>{title}</h1>
        {children}
      </div>
    </PageContainer>
  );
}

export type CheckoutLayoutProps = Omit<CheckoutPageProps, "children"> & {
  /** Above both columns: what concerns the whole order. */
  notice?: ReactNode;
  main: ReactNode;
  /** The summary; below everything else when narrow. */
  side: ReactNode;
  /** Something in the order is being refreshed. */
  busy?: boolean;
};

export function CheckoutLayout({ title, back, notice, main, side, busy }: CheckoutLayoutProps) {
  return (
    <CheckoutPage title={title} back={back}>
      {notice}
      <div className={classes.columns} aria-busy={busy || undefined}>
        <div className={classes.main}>{main}</div>
        <div className={classes.side}>{side}</div>
      </div>
    </CheckoutPage>
  );
}

export type CheckoutCardProps = {
  title: string;
  titleRef?: TitledCardProps["titleRef"];
  /** At the right of the title. */
  action?: ReactNode;
  /** The closer spacing around the products. */
  close?: boolean;
  children: ReactNode;
};

/** One card of the page. */
export function CheckoutCard({ title, titleRef, action, close, children }: CheckoutCardProps) {
  return (
    <TitledCard
      title={title}
      level={2}
      titleRef={titleRef}
      aside={action}
      className={close ? `${classes.card} ${classes.close}` : classes.card}
    >
      {children}
    </TitledCard>
  );
}

export type CheckoutRecipientProps = {
  contact: string;
  /** Left out while it is edited. */
  address?: string;
};

/** Who receives the order and where. */
export function CheckoutRecipient({ contact, address }: CheckoutRecipientProps) {
  return (
    <>
      <p className={text.label}>{contact}</p>
      {address && <p className={text.muted}>{address}</p>}
    </>
  );
}
