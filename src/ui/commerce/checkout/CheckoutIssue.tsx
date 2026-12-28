// What stops the order, or part of it. Not in Figma: the error text and the compact outline Button.
import { Button } from "@mantine/core";
import type { ReactNode } from "react";
import card from "../../shared/Card.module.css";
import { ErrorText } from "../../shared/ErrorText";
import classes from "./CheckoutIssue.module.css";

export type CheckoutIssueProps = {
  message: string;
  /** On a card of its own, for what stands outside the cards. */
  raised?: boolean;
  /** News more than an error: a screen reader finishes what it is saying first. */
  polite?: boolean;
  /** `IssueButton`s that solve it. */
  children?: ReactNode;
};

export function CheckoutIssue({ message, raised, polite, children }: CheckoutIssueProps) {
  return (
    <div
      className={
        raised ? `${classes.root} ${classes.alone} ${card.card} ${card.raised}` : classes.root
      }
    >
      <ErrorText polite={polite}>{message}</ErrorText>
      {children && <div className={classes.actions}>{children}</div>}
    </div>
  );
}

export type IssueButtonProps = {
  children: string;
  disabled?: boolean;
  /** A link instead of a button. */
  href?: string;
  onClick?: () => void;
};

export function IssueButton({ href, ...button }: IssueButtonProps) {
  const look = { variant: "outline", size: "compact" } as const;
  return href ? (
    <Button component="a" href={href} {...look} {...button} />
  ) : (
    <Button {...look} {...button} />
  );
}
